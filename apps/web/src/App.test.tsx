import { act, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

// UT-AU-111・118・119・124・126（ルートの表）。詳細設計 auth.md §4.6・§6.2

const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };
const unauthorized = () =>
  Response.json({ status: "error", code: "unauthorized" }, { status: 401 });

// パスごとに応答を返す fetch の偽物。/api/me の応答は呼ばれた順に使い、最後のものを繰り返す
function stubApi(meResponses: (() => Response)[]) {
  let meCalls = 0;
  const fetchFn = vi.fn<typeof fetch>((input) => {
    // 画面の API は、どれもパスの文字列で呼ぶ
    const path = input as string;
    if (path === "/api/me") {
      const next = meResponses[Math.min(meCalls, meResponses.length - 1)];
      meCalls += 1;
      return Promise.resolve(next ? next() : unauthorized());
    }
    if (path === "/api/health") {
      return Promise.resolve(Response.json({ status: "ok" }));
    }
    if (path === "/api/auth/sign-out") {
      return Promise.resolve(Response.json({ success: true }));
    }
    return Promise.reject(new Error(`unexpected request: ${path}`));
  });
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}

let navigate!: NavigateFunction;

// 今のパスを画面に出し、履歴を動かす関数を取り出す部品
function Probe() {
  const location = useLocation();
  const navigateFn = useNavigate();
  // 描画のあとに取り出す（描画の中で外の変数を書き換えない）
  useEffect(() => {
    navigate = navigateFn;
  });
  return <output data-testid="path">{location.pathname}</output>;
}

function renderApp(initialEntries: string[], initialIndex = 0) {
  render(
    <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
      <App />
      <Probe />
    </MemoryRouter>,
  );
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App routes", () => {
  it("shows SCR-01 at /login", async () => {
    stubApi([unauthorized]);

    renderApp(["/login"]);

    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });

  // UT-AU-111
  it("shows SCR-02 without calling any API and without showing the error value", () => {
    const fetchFn = stubApi([unauthorized]);

    renderApp(["/not-invited?error=unable_to_create_session"]);

    expect(screen.getByRole("heading", { name: "招待されていません" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "招待されたメールアドレスの Google アカウントでログインしてください。うまくいかないときは、時間をおいてもう一度お試しください。",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ログイン画面に戻る" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(document.body).not.toHaveTextContent("unable_to_create_session");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  // UT-AU-126: SCR-12・13 は公開のページ。門番の外なので、API を呼ばずに出る（本文は features.md §4.9。UT-FT-150）
  it.each([
    ["/terms", "利用規約", "1. この規約について"],
    ["/privacy", "プライバシーポリシー", "1. 取得する情報"],
  ])("shows the public page at %s without calling any API", (path, title, firstSection) => {
    const fetchFn = stubApi([unauthorized]);

    renderApp([path]);

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: firstSection })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(pathOf()).toBe(path);
    expect(screen.queryByRole("button", { name: "ログアウト" })).not.toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("opens the terms page from the link on SCR-01 while signed out", async () => {
    const user = userEvent.setup();
    stubApi([unauthorized]);
    renderApp(["/login"]);

    await user.click(await screen.findByRole("link", { name: "利用規約" }));

    expect(screen.getByRole("heading", { level: 1, name: "利用規約" })).toBeInTheDocument();
    expect(pathOf()).toBe("/terms");
  });

  it("moves / to /login when signed out, without showing data", async () => {
    stubApi([unauthorized]);

    renderApp(["/"]);

    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
    expect(screen.queryByTestId("health-status")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ログアウト" })).not.toBeInTheDocument();
  });

  it("shows the header and the temporary SCR-04 at / for a member", async () => {
    stubApi([() => Response.json(memberMe)]);

    renderApp(["/"]);

    expect(await screen.findByRole("button", { name: "ログアウト" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "fisherman" })).toBeInTheDocument();
    // SCR-04 の仮の画面は、ログインしたあとに /api/health を読む（HomePage）
    expect(await screen.findByText("正常")).toHaveAttribute("data-state", "ok");
    expect(pathOf()).toBe("/");
  });

  it("moves / to SCR-03 at /welcome before onboarding, under the header", async () => {
    stubApi([() => Response.json(onboardingMe)]);

    renderApp(["/"]);

    expect(await screen.findByRole("heading", { name: "はじめての設定" })).toBeInTheDocument();
    expect(pathOf()).toBe("/welcome");
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toContainElement(
      screen.getByRole("heading", { name: "はじめての設定" }),
    );
    expect(screen.queryByTestId("health-status")).not.toBeInTheDocument();
  });

  it("shows notFound for an unknown path to a member", async () => {
    stubApi([() => Response.json(memberMe)]);

    renderApp(["/does-not-exist"]);

    expect(
      await screen.findByRole("heading", { name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeInTheDocument();
    expect(pathOf()).toBe("/does-not-exist");
  });

  // 同意前は、知らないパスでも SCR-03 に移す（§4.6。PR-6 で RequireOnboarding を付けた）
  it("moves an unknown path to SCR-03 at /welcome before onboarding", async () => {
    stubApi([() => Response.json(onboardingMe)]);

    renderApp(["/does-not-exist"]);

    expect(await screen.findByRole("heading", { name: "はじめての設定" })).toBeInTheDocument();
    expect(pathOf()).toBe("/welcome");
    expect(screen.queryByText("ページが見つかりません")).not.toBeInTheDocument();
  });

  it("moves an unknown path to /login when signed out", async () => {
    stubApi([unauthorized]);

    renderApp(["/does-not-exist"]);

    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
    expect(screen.queryByText("ページが見つかりません")).not.toBeInTheDocument();
  });

  // UT-AU-118
  it("does not show the previous page after signing out and going back", async () => {
    const user = userEvent.setup();
    // 1 回目の /api/me は同意済み、ログアウトのあとは 401
    stubApi([() => Response.json(memberMe), unauthorized]);
    renderApp(["/", "/"], 1);

    expect(await screen.findByTestId("health-status")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "ログアウト" }));
    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");

    await act(async () => {
      await navigate(-1);
    });

    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
    expect(screen.queryByTestId("health-status")).not.toBeInTheDocument();
    expect(screen.queryByText(/近くの釣りスポット/)).not.toBeInTheDocument();
  });
});

// UT-AU-119: PR-6 で /welcome を足したあとの、ルートの表（§4.6）のすべてのパスと門番
describe("UT-AU-119: every path of the route table", () => {
  type Screen = "login" | "notInvited" | "terms" | "privacy" | "welcome" | "home" | "notFound";

  // それぞれの画面が出たことを確かめる目印
  const markers: Record<Screen, () => Promise<HTMLElement>> = {
    login: () => screen.findByRole("button", { name: "Google でログイン" }),
    notInvited: () => screen.findByRole("heading", { name: "招待されていません" }),
    terms: () => screen.findByRole("heading", { level: 1, name: "利用規約" }),
    privacy: () => screen.findByRole("heading", { level: 1, name: "プライバシーポリシー" }),
    welcome: () => screen.findByRole("heading", { name: "はじめての設定" }),
    home: () => screen.findByTestId("health-status"),
    notFound: () => screen.findByRole("heading", { name: "ページが見つかりません" }),
  };

  const states = {
    signedOut: unauthorized,
    onboarding: () => Response.json(onboardingMe),
    member: () => Response.json(memberMe),
  };

  it.each<[string, keyof typeof states, Screen, string]>([
    ["/login", "signedOut", "login", "/login"],
    ["/login", "onboarding", "welcome", "/welcome"],
    ["/login", "member", "home", "/"],
    ["/not-invited", "signedOut", "notInvited", "/not-invited"],
    ["/terms", "signedOut", "terms", "/terms"],
    ["/privacy", "signedOut", "privacy", "/privacy"],
    ["/welcome", "signedOut", "login", "/login"],
    ["/welcome", "onboarding", "welcome", "/welcome"],
    ["/welcome", "member", "home", "/"],
    ["/", "signedOut", "login", "/login"],
    ["/", "onboarding", "welcome", "/welcome"],
    ["/", "member", "home", "/"],
    ["/does-not-exist", "signedOut", "login", "/login"],
    ["/does-not-exist", "onboarding", "welcome", "/welcome"],
    ["/does-not-exist", "member", "notFound", "/does-not-exist"],
  ])("%s while %s shows %s at %s", async (path, state, expected, finalPath) => {
    stubApi([states[state]]);

    renderApp([path]);

    expect(await markers[expected]()).toBeInTheDocument();
    expect(pathOf()).toBe(finalPath);
  });
});
