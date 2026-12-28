import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthProvider";
import { RequireAdmin, RequireAuth, RequireOnboarding } from "./RequireAuth";

// UT-AU-107（RequireAuth）と、RequireOnboarding の分かれ方。詳細設計 auth.md §4.6・§6.2

const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function stubFetch(...responses: (Response | Promise<Response> | Error)[]) {
  const fetchFn = vi.fn<typeof fetch>();
  for (const response of responses) {
    if (response instanceof Error) {
      fetchFn.mockRejectedValueOnce(response);
    } else {
      fetchFn.mockReturnValueOnce(Promise.resolve(response));
    }
  }
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

function renderGuarded() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/welcome" element={<p>welcome page</p>} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <RequireOnboarding>
                  <p>member data</p>
                </RequireOnboarding>
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("RequireAuth", () => {
  it("reads /api/me once and shows only the loading state until it ends", async () => {
    const response = deferred<Response>();
    const fetchFn = stubFetch(response.promise);

    renderGuarded();

    expect(screen.getByRole("status")).toHaveTextContent("読み込み中…");
    // 読み込み中の表示も main と見出しで包む
    expect(screen.getByRole("main")).toContainElement(screen.getByRole("status"));
    expect(screen.getByRole("heading", { level: 1, name: "fisherman" })).toBeInTheDocument();
    expect(screen.queryByText("member data")).not.toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toBe("/api/me");

    await act(async () => {
      response.resolve(Response.json(memberMe));
      await response.promise;
    });

    expect(await screen.findByText("member data")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("moves to /login on 401 without showing the content", async () => {
    stubFetch(Response.json({ status: "error", code: "unauthorized" }, { status: 401 }));

    renderGuarded();

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(screen.queryByText("member data")).not.toBeInTheDocument();
  });

  it("moves to /welcome before onboarding", async () => {
    stubFetch(Response.json(onboardingMe));

    renderGuarded();

    expect(await screen.findByText("welcome page")).toBeInTheDocument();
    expect(screen.queryByText("member data")).not.toBeInTheDocument();
  });

  it("shows the connection error and reads again with the retry button", async () => {
    const user = userEvent.setup();
    const fetchFn = stubFetch(new TypeError("Failed to fetch"), Response.json(memberMe));

    renderGuarded();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "接続できません。もう一度お試しください。",
    );
    expect(screen.queryByText("member data")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "再読み込み" }));

    expect(await screen.findByText("member data")).toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("shows the connection error for a 5xx response", async () => {
    stubFetch(Response.json({ status: "error", code: "internal" }, { status: 500 }));

    renderGuarded();

    expect(await screen.findByRole("alert")).toHaveTextContent("接続できません");
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeInTheDocument();
  });

  it("wraps the connection error in main with a heading, without taking the focus at first", async () => {
    stubFetch(new TypeError("Failed to fetch"));

    renderGuarded();

    const alert = await screen.findByRole("alert");
    const main = screen.getByRole("main");
    expect(main).toContainElement(alert);
    expect(main).toContainElement(screen.getByRole("button", { name: "再読み込み" }));
    expect(screen.getByRole("heading", { level: 1, name: "fisherman" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "再読み込み" })).not.toHaveFocus();
    // 文言をボタンの説明にする（§4.6）
    expect(screen.getByRole("button", { name: "再読み込み" })).toHaveAccessibleDescription(
      "接続できません。もう一度お試しください。",
    );
  });

  it("moves the focus back to the retry button when reading fails again", async () => {
    const user = userEvent.setup();
    const second = deferred<Response>();
    const fetchFn = stubFetch(new TypeError("Failed to fetch"), second.promise);

    renderGuarded();
    await user.click(await screen.findByRole("button", { name: "再読み込み" }));

    // 読み直している間はボタンが消え、読み込み中だけを出す
    expect(screen.getByRole("status")).toHaveTextContent("読み込み中…");
    expect(screen.queryByRole("button", { name: "再読み込み" })).not.toBeInTheDocument();

    await act(async () => {
      second.resolve(Response.json({ status: "error", code: "internal" }, { status: 503 }));
      await second.promise;
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("接続できません");
    expect(screen.getByRole("button", { name: "再読み込み" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "再読み込み" })).toHaveAccessibleDescription(
      "接続できません。もう一度お試しください。",
    );
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

// UT-FT-143 の RequireAdmin（features.md §2.1 #56・§4.7.1）。運営者でないときの一覧の画面は AdminReportsPage.test.tsx
describe("RequireAdmin", () => {
  function renderAdminGuard(guarded: boolean) {
    const content = (
      <RequireAdmin>
        <p>admin data</p>
      </RequireAdmin>
    );
    render(
      <MemoryRouter initialEntries={["/"]}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={guarded ? <RequireAuth>{content}</RequireAuth> : content} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
  }

  it("shows the children to an admin", async () => {
    stubFetch(Response.json({ ...memberMe, isAdmin: true }));

    renderAdminGuard(true);

    expect(await screen.findByText("admin data")).toBeInTheDocument();
  });

  it("shows only notFound to a member who is not an admin", async () => {
    stubFetch(Response.json(memberMe));

    renderAdminGuard(true);

    expect(
      await screen.findByRole("heading", { level: 1, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("admin data")).not.toBeInTheDocument();
  });

  it("shows only notFound before /api/me is read (not a member state)", () => {
    const fetchFn = stubFetch();

    renderAdminGuard(false);

    expect(
      screen.getByRole("heading", { level: 1, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("admin data")).not.toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
