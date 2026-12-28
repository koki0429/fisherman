import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startGoogleSignIn } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { LoginPage } from "./LoginPage";

// UT-AU-109・110・127（SCR-01）。詳細設計 auth.md §4.6・§6.2
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  startGoogleSignIn: vi.fn(),
}));

const mockedStart = vi.mocked(startGoogleSignIn);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function stubMe(response: Response) {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

function renderLogin() {
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>home page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  stubMe(Response.json({ status: "error", code: "unauthorized" }, { status: 401 }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockedStart.mockReset();
});

describe("LoginPage", () => {
  it("shows the button and the links to the terms and the privacy policy", async () => {
    renderLogin();

    expect(screen.getByRole("heading", { name: "fisherman" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ログイン" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "利用規約" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "プライバシーポリシー" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    const button = await screen.findByRole("button", { name: "Google でログイン" });
    expect(button).toBeEnabled();
    // 失敗する前は、ボタンに説明を付けない
    expect(button).not.toHaveAttribute("aria-describedby");
    // データは 1 件も出さない: 操作できるものは、このボタンと 2 つのリンクだけ（ヘッダーのメニューや一覧を出さない）
    expect(screen.getAllByRole("button").map((element) => element.textContent)).toEqual([
      "Google でログイン",
    ]);
    expect(screen.getAllByRole("link").map((element) => element.textContent)).toEqual([
      "利用規約",
      "プライバシーポリシー",
    ]);
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("checks /api/me once when shown", () => {
    const fetchFn = stubMe(
      Response.json({ status: "error", code: "unauthorized" }, { status: 401 }),
    );

    renderLogin();

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toBe("/api/me");
  });

  it("starts the Google sign-in once and disables the button", async () => {
    const user = userEvent.setup();
    mockedStart.mockReturnValue(new Promise<void>(() => undefined));
    renderLogin();
    const button = screen.getByRole("button", { name: "Google でログイン" });

    await user.click(button);
    await user.click(button);

    expect(mockedStart).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();
  });

  it("shows the error and enables the button again when the sign-in cannot start", async () => {
    const user = userEvent.setup();
    const start = deferred<undefined>();
    mockedStart.mockReturnValue(start.promise);
    renderLogin();
    const button = screen.getByRole("button", { name: "Google でログイン" });

    await user.click(button);
    expect(button).toBeDisabled();
    // 押せない間にフォーカスが外れた状態（ブラウザは押せなくなったボタンからフォーカスを外す）を作る
    act(() => {
      button.blur();
    });
    expect(button).not.toHaveFocus();
    await act(async () => {
      start.reject(new Error("Unexpected sign-in URL"));
      await start.promise.catch(() => undefined);
    });

    expect(screen.getByRole("alert")).toHaveTextContent("ログインを始められませんでした");
    expect(button).toBeEnabled();
    expect(button).toHaveFocus();
    // 失敗したときは、文言をボタンの説明にする（§4.6）
    expect(button).toHaveAccessibleDescription(
      "ログインを始められませんでした。もう一度お試しください。",
    );

    // もう一度押すと、前のエラーを消して始め直す（ボタンの説明も外す）
    mockedStart.mockReturnValue(new Promise<void>(() => undefined));
    await user.click(button);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(button).not.toHaveAttribute("aria-describedby");
    expect(mockedStart).toHaveBeenCalledTimes(2);
  });

  it("enables the button again when the page is restored from the back-forward cache", async () => {
    const user = userEvent.setup();
    mockedStart.mockReturnValue(new Promise<void>(() => undefined));
    renderLogin();
    const button = screen.getByRole("button", { name: "Google でログイン" });
    await user.click(button);
    expect(button).toBeDisabled();

    // bfcache からではない表示（persisted が false）では変えない
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
    });
    expect(button).toBeDisabled();

    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(button).toBeEnabled();
    expect(mockedStart).toHaveBeenCalledTimes(1);
  });

  it("stops listening to pageshow after it is removed", async () => {
    const user = userEvent.setup();
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    mockedStart.mockReturnValue(new Promise<void>(() => undefined));
    const { unmount } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: "Google でログイン" }));
    const listener = addSpy.mock.calls.find(([type]) => type === "pageshow")?.[1];
    expect(listener).toBeTypeOf("function");

    unmount();

    expect(removeSpy).toHaveBeenCalledWith("pageshow", listener);
  });

  it.each([
    ["a member", { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false }],
    ["before onboarding", { status: "ok", displayName: null, onboarded: false, isAdmin: false }],
  ])("moves to / when already signed in as %s", async (_name, me) => {
    stubMe(Response.json(me));

    renderLogin();

    expect(await screen.findByText("home page")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Google でログイン" })).not.toBeInTheDocument();
  });
});
