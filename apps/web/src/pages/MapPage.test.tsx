import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpotSummary } from "../../shared/api";
import { ApiError, fetchSpots } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { MapCanvas, type MapCanvasProps } from "../map/MapCanvas";
import MapPage from "./MapPage";

// UT-FT-122: SCR-05 地図（詳細設計 features.md §2.1 #45・§3.1・§4.7.2・§6.2）。FR-014・FR-020・FR-022。
// MapCanvas（CX-6。MapLibre は jsdom で動かない）は偽物にし、受け取った値を記録して、地図の出来事を呼べるようにする

vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchSpots: vi.fn(),
}));

vi.mock("../map/MapCanvas", () => ({
  MapCanvas: vi.fn(() => <div data-testid="map-canvas" />),
}));

const mockedMapCanvas = vi.mocked(MapCanvas);
const mockedFetchSpots = vi.mocked(fetchSpots);

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

function spot(n: number, name: string, overrides: Partial<SpotSummary> = {}): SpotSummary {
  return {
    id: uuid(n),
    name,
    lat: 10 + n / 10,
    lng: 123 + n / 10,
    fishingStatus: "unknown",
    hidden: false,
    ...overrides,
  };
}

const spots: SpotSummary[] = [
  spot(3, "うみの桟橋", { fishingStatus: "banned" }),
  spot(1, "あさひ港", { fishingStatus: "allowed" }),
  spot(2, "いしの浜", { fishingStatus: "conditional", hidden: true }),
];

function Probe() {
  const location = useLocation();
  return <output data-testid="path">{`${location.pathname}${location.search}`}</output>;
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={["/map"]}>
      <AuthProvider>
        <Probe />
        <Routes>
          <Route path="/map" element={<MapPage />} />
          <Route path="/spots/:id" element={<p>spot detail page</p>} />
          <Route path="/spots/new" element={<p>spot new page</p>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

// MapCanvas が最後に受け取った値
function lastCanvasProps(): MapCanvasProps {
  const call = mockedMapCanvas.mock.lastCall;
  if (!call) {
    throw new Error("MapCanvas was not rendered");
  }
  return call[0];
}

beforeEach(() => {
  mockedFetchSpots.mockResolvedValue({ status: "ok", spots });
});

afterEach(() => {
  mockedFetchSpots.mockReset();
  mockedMapCanvas.mockClear();
});

describe("UT-FT-122: MapPage", () => {
  it("読み込み中は見出し・使い方と「読み込み中…」だけを出し、地図を作らない", () => {
    mockedFetchSpots.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getByRole("heading", { level: 1, name: "地図" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "ピンを押すと釣り場の詳細を開きます。地図を長押し（パソコンはクリック）すると、その場所に釣り場を登録できます。",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("読み込み中…")).toHaveAttribute("role", "status");
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    expect(mockedMapCanvas).not.toHaveBeenCalled();
  });

  it("API-030 の釣り場をそのまま MapCanvas に渡す", async () => {
    renderPage();

    expect(await screen.findByTestId("map-canvas")).toBeInTheDocument();
    expect(mockedFetchSpots).toHaveBeenCalledTimes(1);
    expect(lastCanvasProps().spots).toEqual(spots);
    expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument();
  });

  it("地図の部品（maplibre-gl）のライセンスの文へのリンクを出す（P-F16。ビルドで写すファイル）", async () => {
    renderPage();
    await screen.findByTestId("map-canvas");

    expect(
      screen.getByRole("link", { name: "地図の部品（MapLibre）のライセンス" }),
    ).toHaveAttribute("href", "/licenses/maplibre-gl.txt");
  });

  it("凡例に 4 つの値の文字を出す（FR-022。色だけに頼らない）", async () => {
    renderPage();

    const legend = await screen.findByRole("region", { name: "凡例" });
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["釣り可", "条件付き", "禁止", "未確認"]);
  });

  it("釣り場の一覧は名前の順で、詳細へのリンク・釣りの可否の文字・運営者には「非表示」の印", async () => {
    renderPage();

    const list = await screen.findByRole("region", { name: "釣り場の一覧" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "あさひ港 (釣り可)",
      "いしの浜 (条件付き) 非表示",
      "うみの桟橋 (禁止)",
    ]);
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["あさひ港", `/spots/${uuid(1)}`],
      ["いしの浜", `/spots/${uuid(2)}`],
      ["うみの桟橋", `/spots/${uuid(3)}`],
    ]);
  });

  it("釣り場が 0 件なら「まだ釣り場がありません。」を出し、地図は出す", async () => {
    mockedFetchSpots.mockResolvedValue({ status: "ok", spots: [] });
    renderPage();

    const list = await screen.findByRole("region", { name: "釣り場の一覧" });
    expect(within(list).getByText("まだ釣り場がありません。")).toBeInTheDocument();
    expect(within(list).queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByTestId("map-canvas")).toBeInTheDocument();
    expect(lastCanvasProps().spots).toEqual([]);
  });

  it("ピン（onSelectSpot）→ /spots/:id に移る", async () => {
    renderPage();
    await screen.findByTestId("map-canvas");

    act(() => {
      lastCanvasProps().onSelectSpot(uuid(3));
    });

    expect(await screen.findByText("spot detail page")).toBeInTheDocument();
    expect(pathOf()).toBe(`/spots/${uuid(3)}`);
  });

  it("場所を選ぶ（onPickLocation）→ 6 桁に丸めた緯度・経度の確認 →「ここに登録する」で /spots/new?lat=&lng=", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("map-canvas");
    expect(screen.queryByRole("region", { name: "この場所に釣り場を登録しますか？" })).toBeNull();

    act(() => {
      lastCanvasProps().onPickLocation({ lat: 10.31574449, lng: 123.88540051 });
    });

    const confirm = screen.getByRole("region", { name: "この場所に釣り場を登録しますか？" });
    expect(confirm).toHaveTextContent("緯度: 10.315744 / 経度: 123.885401");
    const register = within(confirm).getByRole("button", { name: "ここに登録する" });
    // 地図の下に出るので、確認のボタンにフォーカスを移す
    expect(register).toHaveFocus();

    await user.click(register);

    expect(await screen.findByText("spot new page")).toBeInTheDocument();
    expect(pathOf()).toBe("/spots/new?lat=10.315744&lng=123.885401");
  });

  it("負の緯度・経度と -0 も 6 桁に丸めて渡す", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("map-canvas");

    act(() => {
      lastCanvasProps().onPickLocation({ lat: -0.0000001, lng: -179.9999996 });
    });
    const confirm = screen.getByRole("region", { name: "この場所に釣り場を登録しますか？" });
    expect(confirm).toHaveTextContent("緯度: 0 / 経度: -180");

    await user.click(within(confirm).getByRole("button", { name: "ここに登録する" }));

    expect(pathOf()).toBe("/spots/new?lat=0&lng=-180");
  });

  it("選び直すと確認の値が変わり、「キャンセル」で確認を閉じる（移らない）", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("map-canvas");

    act(() => {
      lastCanvasProps().onPickLocation({ lat: 10, lng: 123 });
    });
    act(() => {
      lastCanvasProps().onPickLocation({ lat: 10.5, lng: 123.5 });
    });
    const confirm = screen.getByRole("region", { name: "この場所に釣り場を登録しますか？" });
    expect(confirm).toHaveTextContent("緯度: 10.5 / 経度: 123.5");

    await user.click(within(confirm).getByRole("button", { name: "キャンセル" }));

    expect(screen.queryByRole("region", { name: "この場所に釣り場を登録しますか？" })).toBeNull();
    expect(pathOf()).toBe("/map");
  });

  it("地図を作れない（onError）→「地図を表示できません。」で、凡例と一覧は残る", async () => {
    renderPage();
    await screen.findByTestId("map-canvas");

    act(() => {
      lastCanvasProps().onError();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "地図を表示できません。釣り場の一覧は下から開けます。",
    );
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "凡例" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "釣り場の一覧" })).getAllByRole("link"),
    ).toHaveLength(3);
    // ライセンスの文へのリンクも残る（地図の部品は配られているため）
    expect(
      screen.getByRole("link", { name: "地図の部品（MapLibre）のライセンス" }),
    ).toBeInTheDocument();
  });

  it("API-030 の 401 なら /login に移る", async () => {
    mockedFetchSpots.mockRejectedValue(new ApiError(401, "unauthorized"));
    renderPage();

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(mockedMapCanvas).not.toHaveBeenCalled();
  });

  it("API-030 の 5xx なら errorUnknown を出し、地図・凡例・一覧を出さない", async () => {
    mockedFetchSpots.mockRejectedValue(new ApiError(503, "unknown"));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
    expect(screen.queryByTestId("map-canvas")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "釣り場の一覧" })).not.toBeInTheDocument();
    expect(screen.queryByText("読み込み中…")).not.toBeInTheDocument();
  });
});
