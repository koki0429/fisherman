import { act, render, screen, waitFor } from "@testing-library/react";
import { useEffect } from "react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatchItem } from "../shared/api";
import { fetchAdminReports, fetchCatches, fetchSpot, fetchSpotChanges, fetchSpots } from "./api";
import { App } from "./App";

// UT-AU-111・118・119・124・126（ルートの表）。詳細設計 auth.md §4.6・§6.2
// UT-FT-115（features.md のルート）と FR-001 の受入基準（ログイン後にタイムラインが表示される）。features.md §4.7.1・§6.2

// 画面の API（釣果・釣り場）は偽物にする（API の実装に頼らない）。/api/me とログアウトは fetch の偽物で返す
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  fetchCatches: vi.fn(),
  fetchSpots: vi.fn(),
  fetchSpot: vi.fn(),
  fetchSpotChanges: vi.fn(),
  fetchAdminReports: vi.fn(),
}));

// 地図の描画（CX-6。maplibre-gl は jsdom で動かない）は偽物にする（features.md §7 の「lazy の地図の画面」）
vi.mock("./map/MapCanvas", () => ({
  MapCanvas: () => <div data-testid="map-canvas" />,
}));

const catchItem: CatchItem = {
  id: "00000000-0000-4000-8000-000000000001",
  spot: { id: "00000000-0000-4000-8000-0000000000a1", name: "Moalboal の桟橋" },
  authorName: "花子",
  caughtOn: "2026-12-27",
  species: "アジ",
  sizeText: null,
  count: null,
  body: null,
  createdAt: Date.UTC(2026, 11, 27, 1, 0),
  isMine: false,
  hidden: false,
  spotHidden: false,
};

const unknownInfo = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
  updatedByName: null,
} as const;

beforeEach(() => {
  vi.mocked(fetchCatches).mockResolvedValue({
    status: "ok",
    catches: [catchItem],
    nextCursor: null,
  });
  vi.mocked(fetchSpots).mockResolvedValue({ status: "ok", spots: [] });
  vi.mocked(fetchSpot).mockResolvedValue({
    status: "ok",
    spot: {
      id: catchItem.spot.id,
      name: catchItem.spot.name,
      lat: 9.9426,
      lng: 123.3962,
      createdByName: "太郎",
      createdAt: Date.UTC(2026, 11, 20),
      version: Date.UTC(2026, 11, 20),
      hidden: false,
      fee: unknownInfo,
      fishing: unknownInfo,
    },
  });
  vi.mocked(fetchSpotChanges).mockResolvedValue({ status: "ok", changes: [], nextCursor: null });
  vi.mocked(fetchAdminReports)
    .mockReset()
    .mockResolvedValue({ status: "ok", reports: [], nextCursor: null });
});

const memberMe = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };
const onboardingMe = { status: "ok", displayName: null, onboarded: false, isAdmin: false };
const adminMe = { status: "ok", displayName: "運営", onboarded: true, isAdmin: true };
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
    expect(screen.queryByRole("heading", { name: "タイムライン" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ログアウト" })).not.toBeInTheDocument();
    expect(fetchCatches).not.toHaveBeenCalled();
  });

  // FR-001 の受入基準「ログイン後にタイムラインが表示される」（auth.md §9.1 から引き継いだもの。UT-FT-111・115）
  it("shows the header with the menu and SCR-04 timeline at / for a member", async () => {
    stubApi([() => Response.json(memberMe)]);

    renderApp(["/"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "タイムライン" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toContainElement(
      await screen.findByRole("link", { name: "Moalboal の桟橋" }),
    );
    expect(screen.getByText("花子")).toBeInTheDocument();
    expect(fetchCatches).toHaveBeenCalledExactlyOnceWith({ cursor: null });
    expect(screen.getByRole("button", { name: "ログアウト" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "メニュー" })).toBeInTheDocument();
    expect(pathOf()).toBe("/");
  });

  it("resets SCR-06 when the header link moves /catches/new?spotId= to /catches/new", async () => {
    const user = userEvent.setup();
    stubApi([() => Response.json(memberMe)]);
    vi.mocked(fetchSpots).mockResolvedValue({
      status: "ok",
      spots: [
        {
          id: catchItem.spot.id,
          name: catchItem.spot.name,
          lat: 9.9,
          lng: 123.4,
          fishingStatus: "unknown",
          hidden: false,
        },
      ],
    });
    renderApp([`/catches/new?spotId=${catchItem.spot.id}`]);
    const spotSelect = await screen.findByRole("combobox", { name: "釣り場" });
    expect(spotSelect).toHaveValue(catchItem.spot.id);
    await user.type(screen.getByRole("textbox", { name: "魚の種類" }), "アジ");

    await user.click(screen.getByRole("link", { name: "釣果を投稿" }));

    // 前に選んだ釣り場と入力が残らない（画面を作り直し、釣り場の一覧も読み直す）
    expect(pathOf()).toBe("/catches/new");
    await waitFor(() => {
      expect(fetchSpots).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByRole("combobox", { name: "釣り場" })).toHaveValue("");
    expect(screen.getByRole("textbox", { name: "魚の種類" })).toHaveValue("");
  });

  // SCR-08 は ?lat=&lng= が変わったら作り直す（位置の初めの値は、開いたときの ?lat=&lng= から作るため。F7 の地図から移るとき）
  it("resets SCR-08 when ?lat=&lng= changes", async () => {
    const user = userEvent.setup();
    stubApi([() => Response.json(memberMe)]);
    renderApp(["/spots/new?lat=10&lng=123"]);
    const lat = await screen.findByRole("textbox", { name: "緯度" });
    expect(lat).toHaveValue("10");
    await user.type(screen.getByRole("textbox", { name: "釣り場の名前" }), "桟橋");

    await act(async () => {
      await navigate("/spots/new?lat=11.5&lng=124");
    });

    expect(screen.getByRole("textbox", { name: "緯度" })).toHaveValue("11.5");
    expect(screen.getByRole("textbox", { name: "経度" })).toHaveValue("124");
    expect(screen.getByRole("textbox", { name: "釣り場の名前" })).toHaveValue("");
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
    expect(screen.queryByRole("heading", { name: "タイムライン" })).not.toBeInTheDocument();
    expect(fetchCatches).not.toHaveBeenCalled();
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

    expect(await screen.findByRole("link", { name: "Moalboal の桟橋" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "ログアウト" }));
    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");

    await act(async () => {
      await navigate(-1);
    });

    expect(await screen.findByRole("button", { name: "Google でログイン" })).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
    expect(screen.queryByRole("heading", { name: "タイムライン" })).not.toBeInTheDocument();
    expect(screen.queryByText("Moalboal の桟橋")).not.toBeInTheDocument();
  });
});

// UT-AU-119: PR-6 で /welcome を足したあとの、ルートの表（§4.6）のすべてのパスと門番。
// UT-FT-115: features.md §4.7.1 のルート（F6: / と /catches/new）も同じ表で確かめる
describe("UT-AU-119: every path of the route table", () => {
  const spotId = catchItem.spot.id;

  type Screen =
    | "login"
    | "notInvited"
    | "terms"
    | "privacy"
    | "welcome"
    | "home"
    | "catchNew"
    | "spotNew"
    | "spotDetail"
    | "spotEdit"
    | "map"
    | "adminReports"
    | "notFound";

  // それぞれの画面が出たことを確かめる目印
  const markers: Record<Screen, () => Promise<HTMLElement>> = {
    login: () => screen.findByRole("button", { name: "Google でログイン" }),
    notInvited: () => screen.findByRole("heading", { name: "招待されていません" }),
    terms: () => screen.findByRole("heading", { level: 1, name: "利用規約" }),
    privacy: () => screen.findByRole("heading", { level: 1, name: "プライバシーポリシー" }),
    welcome: () => screen.findByRole("heading", { name: "はじめての設定" }),
    home: () => screen.findByRole("heading", { level: 1, name: "タイムライン" }),
    catchNew: () => screen.findByRole("heading", { level: 1, name: "釣果の投稿" }),
    spotNew: () => screen.findByRole("heading", { level: 1, name: "釣り場の登録" }),
    spotDetail: () => screen.findByRole("heading", { level: 1, name: "Moalboal の桟橋" }),
    spotEdit: () => screen.findByRole("group", { name: "料金" }),
    map: () => screen.findByTestId("map-canvas"),
    adminReports: () => screen.findByRole("heading", { level: 1, name: "通報の一覧" }),
    notFound: () => screen.findByRole("heading", { name: "ページが見つかりません" }),
  };

  const states = {
    signedOut: unauthorized,
    onboarding: () => Response.json(onboardingMe),
    member: () => Response.json(memberMe),
    admin: () => Response.json(adminMe),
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
    // UT-FT-115: features.md のルート（F6 の分）
    ["/catches/new", "signedOut", "login", "/login"],
    ["/catches/new", "onboarding", "welcome", "/welcome"],
    ["/catches/new", "member", "catchNew", "/catches/new"],
    ["/catches/new?spotId=x", "member", "catchNew", "/catches/new"],
    ["/does-not-exist", "signedOut", "login", "/login"],
    ["/does-not-exist", "onboarding", "welcome", "/welcome"],
    ["/does-not-exist", "member", "notFound", "/does-not-exist"],
    ["/catches/new/extra", "onboarding", "welcome", "/welcome"],
    ["/catches/new/extra", "member", "notFound", "/catches/new/extra"],
    // UT-FT-115: F8 の分（/spots/new・/spots/:id・/spots/:id/edit）
    ["/spots/new?lat=10&lng=123", "signedOut", "login", "/login"],
    ["/spots/new?lat=10&lng=123", "onboarding", "welcome", "/welcome"],
    ["/spots/new?lat=10&lng=123", "member", "spotNew", "/spots/new"],
    [`/spots/${spotId}`, "signedOut", "login", "/login"],
    [`/spots/${spotId}`, "onboarding", "welcome", "/welcome"],
    [`/spots/${spotId}`, "member", "spotDetail", `/spots/${spotId}`],
    [`/spots/${spotId}/edit`, "signedOut", "login", "/login"],
    [`/spots/${spotId}/edit`, "onboarding", "welcome", "/welcome"],
    [`/spots/${spotId}/edit`, "member", "spotEdit", `/spots/${spotId}/edit`],
    [`/spots/${spotId}/edit/extra`, "onboarding", "welcome", "/welcome"],
    [`/spots/${spotId}/edit/extra`, "member", "notFound", `/spots/${spotId}/edit/extra`],
    // UT-FT-115: F7 の分（/map。lazy の読み込み中の表示は App.map.test.tsx）
    ["/map", "signedOut", "login", "/login"],
    ["/map", "onboarding", "welcome", "/welcome"],
    ["/map", "member", "map", "/map"],
    ["/map/extra", "onboarding", "welcome", "/welcome"],
    ["/map/extra", "member", "notFound", "/map/extra"],
    // UT-FT-115: F9 の分（/admin/reports。運営者だけ。運営者でなければ知らないパスと同じ文言）
    ["/admin/reports", "signedOut", "login", "/login"],
    ["/admin/reports", "onboarding", "welcome", "/welcome"],
    ["/admin/reports", "member", "notFound", "/admin/reports"],
    ["/admin/reports", "admin", "adminReports", "/admin/reports"],
    ["/admin/reports/extra", "admin", "notFound", "/admin/reports/extra"],
  ])("%s while %s shows %s at %s", async (path, state, expected, finalPath) => {
    stubApi([states[state]]);

    renderApp([path]);

    expect(await markers[expected]()).toBeInTheDocument();
    expect(pathOf()).toBe(finalPath);
  });
});

describe("UT-FT-115・143: /admin/reports の門番（RequireAdmin）", () => {
  it("メンバー（運営者でない）には知らないパスと同じ文言だけを出し、API-060 を呼ばない", async () => {
    stubApi([() => Response.json(memberMe)]);

    renderApp(["/admin/reports"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "通報の一覧" })).not.toBeInTheDocument();
    expect(vi.mocked(fetchAdminReports)).not.toHaveBeenCalled();
  });

  it("運営者には SCR-14 を出し、API-060 を 1 ページ目から読む", async () => {
    stubApi([() => Response.json(adminMe)]);

    renderApp(["/admin/reports"]);

    expect(await screen.findByText("通報はありません。")).toBeInTheDocument();
    expect(vi.mocked(fetchAdminReports)).toHaveBeenCalledExactlyOnceWith(null);
  });
});
