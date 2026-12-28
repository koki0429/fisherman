import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchSpots } from "./api";
import { App } from "./App";

// UT-FT-115（/map の lazy）: 地図の画面（SCR-05）は開いたときに初めて読み込み、読み込み中は「読み込み中…」を出す
// （features.md §4.7.1・§6.2。NFR-001）。地図の画面のモジュールの読み込みを止めておけるよう、App.test.tsx と分けた
// （モジュールは 1 回読むと残るので、止めて確かめられるのはファイルの最初の 1 回だけ）

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  fetchSpots: vi.fn(),
}));

vi.mock("./map/MapCanvas", () => ({
  MapCanvas: () => <div data-testid="map-canvas" />,
}));

// 地図の画面のモジュールの読み込みを、release() を呼ぶまで止める
const gate = vi.hoisted(() => {
  let release!: () => void;
  const opened = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { opened, release };
});

vi.mock("./pages/MapPage", async (importOriginal) => {
  await gate.opened;
  return importOriginal<typeof import("./pages/MapPage")>();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("UT-FT-115: /map is lazy", () => {
  it("shows 読み込み中… until the map page is loaded, then the map page", async () => {
    vi.mocked(fetchSpots).mockResolvedValue({ status: "ok", spots: [] });
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() =>
        Promise.resolve(
          Response.json({ status: "ok", displayName: "太郎", onboarded: true, isAdmin: false }),
        ),
      ),
    );

    render(
      <MemoryRouter initialEntries={["/map"]}>
        <App />
      </MemoryRouter>,
    );

    // ログインの確認が済んでヘッダーのメニューが出たあとも、地図の画面はまだ読み込み中
    expect(await screen.findByRole("navigation", { name: "メニュー" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("読み込み中…");
    expect(screen.queryByRole("heading", { level: 1, name: "地図" })).not.toBeInTheDocument();
    expect(fetchSpots).not.toHaveBeenCalled();

    gate.release();

    expect(await screen.findByRole("heading", { level: 1, name: "地図" })).toBeInTheDocument();
    expect(await screen.findByTestId("map-canvas")).toBeInTheDocument();
    expect(fetchSpots).toHaveBeenCalledTimes(1);
  });
});
