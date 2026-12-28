import { act, render, screen, within } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, signOut } from "../api";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { Header } from "./Header";

// UT-AU-116・117（SCR-15 のログアウト）。詳細設計 auth.md §3.5・§6.2
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  signOut: vi.fn(),
}));

const mockedSignOut = vi.mocked(signOut);
const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const adminMe = { ...memberMe, isAdmin: true };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };

let navigate!: NavigateFunction;

// ログインの状態（持っているデータ）と今のパスを画面に出し、履歴を戻る関数を取り出す部品
function Probe() {
  const { state } = useAuth();
  const location = useLocation();
  const navigateFn = useNavigate();
  // 描画のあとに取り出す（描画の中で外の変数を書き換えない）
  useEffect(() => {
    navigate = navigateFn;
  });
  return (
    <>
      <output data-testid="state">{JSON.stringify(state)}</output>
      <output data-testid="path">{location.pathname}</output>
    </>
  );
}

async function renderWithMe(me: object = memberMe) {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(Response.json(me)));
  let refresh!: () => Promise<void>;
  function Refresher() {
    const refreshFn = useAuth().refresh;
    useEffect(() => {
      refresh = refreshFn;
    });
    return null;
  }
  render(
    <MemoryRouter initialEntries={["/before", "/"]} initialIndex={1}>
      <AuthProvider>
        <Refresher />
        <Probe />
        <Routes>
          <Route path="/" element={<Header />} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/catches/new" element={<p>catch new page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  await act(() => refresh());
}

afterEach(() => {
  vi.unstubAllGlobals();
  mockedSignOut.mockReset();
});

// 同意済みのメンバーとして描く（ログアウトの UT。auth.md）
async function renderMember() {
  await renderWithMe();
  expect(screen.getByTestId("state")).toHaveTextContent("太郎");
}

describe("Header", () => {
  it("shows the app name and the logout button", async () => {
    await renderMember();

    expect(screen.getByText("fisherman")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeEnabled();
  });

  // UT-AU-116
  it("clears the state and replaces the page with /login after signing out", async () => {
    const user = userEvent.setup();
    mockedSignOut.mockResolvedValue(undefined);
    await renderMember();

    await user.click(screen.getByRole("button", { name: "ログアウト" }));

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(mockedSignOut).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("path")).toHaveTextContent("/login");
    expect(screen.getByTestId("state")).toHaveTextContent('{"status":"signedOut"}');
    expect(screen.getByTestId("state")).not.toHaveTextContent("太郎");

    // replace で移ったので、履歴を 1 つ戻ると / ではなく、その前の項目になる
    await act(async () => {
      await navigate(-1);
    });
    expect(screen.getByTestId("path")).toHaveTextContent("/before");
  });

  // UT-AU-117（4xx は成功と同じ）
  it.each([
    ["401", new ApiError(401, "unauthorized")],
    ["400", new ApiError(400, "unknown")],
  ])("treats %s as signed out", async (_name, error) => {
    const user = userEvent.setup();
    mockedSignOut.mockRejectedValue(error);
    await renderMember();

    await user.click(screen.getByRole("button", { name: "ログアウト" }));

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(screen.getByTestId("state")).toHaveTextContent('{"status":"signedOut"}');
  });

  // UT-AU-117（通信の失敗・5xx は移らない）
  it.each([
    ["a network failure", new TypeError("Failed to fetch")],
    ["500", new ApiError(500, "unknown")],
  ])("stays and shows the error for %s", async (_name, error) => {
    const user = userEvent.setup();
    let fail!: (reason: unknown) => void;
    mockedSignOut.mockReturnValue(
      new Promise<void>((_resolve, reject) => {
        fail = reject;
      }),
    );
    await renderMember();
    const button = screen.getByRole("button", { name: "ログアウト" });

    await user.click(button);
    expect(button).toBeDisabled();
    await act(async () => {
      fail(error);
      await Promise.resolve();
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ログアウトできませんでした。もう一度お試しください。",
    );
    expect(button).toBeEnabled();
    expect(screen.getByTestId("path")).toHaveTextContent("/");
    expect(screen.getByTestId("state")).toHaveTextContent("太郎");

    // もう一度押すと、前のエラーを消して送り直す
    mockedSignOut.mockReturnValue(new Promise<void>(() => undefined));
    await user.click(button);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(mockedSignOut).toHaveBeenCalledTimes(2);
  });
});

// UT-FT-114: SCR-15 のメニュー（詳細設計 features.md §4.7.2）
describe("UT-FT-114: Header のメニュー", () => {
  function menuLinks() {
    const nav = screen.getByRole("navigation", { name: "メニュー" });
    return within(nav)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);
  }

  it("メンバーには 3 つのメニューを出し、通報の一覧は出さない", async () => {
    await renderMember();

    expect(menuLinks()).toEqual([
      ["タイムライン", "/"],
      ["地図", "/map"],
      ["釣果を投稿", "/catches/new"],
    ]);
    expect(screen.queryByRole("link", { name: "通報の一覧" })).not.toBeInTheDocument();
  });

  it("運営者には通報の一覧も出す", async () => {
    await renderWithMe(adminMe);

    expect(menuLinks()).toEqual([
      ["タイムライン", "/"],
      ["地図", "/map"],
      ["釣果を投稿", "/catches/new"],
      ["通報の一覧", "/admin/reports"],
    ]);
  });

  it("同意前はメニューを出さない（ログアウトは出す）", async () => {
    await renderWithMe(onboardingMe);

    expect(screen.getByTestId("state")).toHaveTextContent('"status":"onboarding"');
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeEnabled();
  });

  it("メニューは画面を読み直さずに移る", async () => {
    const user = userEvent.setup();
    await renderMember();
    const fetchFn = vi.mocked(fetch);
    const callsBefore = fetchFn.mock.calls.length;

    await user.click(screen.getByRole("link", { name: "釣果を投稿" }));

    expect(await screen.findByText("catch new page")).toBeInTheDocument();
    expect(screen.getByTestId("path")).toHaveTextContent("/catches/new");
    expect(fetchFn.mock.calls.length).toBe(callsBefore);
  });
});
