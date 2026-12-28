import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import type {
  CatchListResponse,
  MeResponse,
  SpotChangesResponse,
  SpotDetailResponse,
  SpotListResponse,
} from "../shared/api";
import { expectNoUnexpectedApiCalls, mockApi, type MockApi } from "./fixtures/mock-api";

// 地図の E2E（詳細設計 features.md §2.1 #47・§6.3。CX-6 の代わりの確かめ方）。
// E2E-FT-01〜03（ピンから詳細へ・場所を選ぶ）、07（出典）、08・09（拡大・移動）。
// 画面の API と、地図のスタイル・タイル（https://tiles.openfreemap.org/**）は偽物にする（CI が外のサイトに頼らない）。
// Chromium で WebGL が使えることが前提（要確認 C-F03）。パソコンの大きさは "chromium"、スマホは "mobile"（Pixel 7）の
// プロジェクトで動かす（playwright.config.ts）

const member: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };

const spotId = "00000000-0000-4000-8000-000000000001";
// 地図の最初の中心（src/map/config.ts の MAP_INITIAL_VIEW）に置いた釣り場
const spots: SpotListResponse = {
  status: "ok",
  spots: [
    {
      id: spotId,
      name: "セブの真ん中の桟橋",
      lat: 10.35,
      lng: 123.75,
      fishingStatus: "banned",
      hidden: false,
    },
  ],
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

const detail: SpotDetailResponse = {
  status: "ok",
  spot: {
    id: spotId,
    name: "セブの真ん中の桟橋",
    lat: 10.35,
    lng: 123.75,
    createdByName: "太郎",
    createdAt: Date.UTC(2026, 11, 20),
    version: Date.UTC(2026, 11, 20),
    hidden: false,
    fee: unknownInfo,
    fishing: { ...unknownInfo, status: "unknown" },
  },
};

const noCatches: CatchListResponse = { status: "ok", catches: [], nextCursor: null };
const noChanges: SpotChangesResponse = { status: "ok", changes: [], nextCursor: null };

const styleFile = fileURLToPath(new URL("./fixtures/map-style.json", import.meta.url));
const tileFile = fileURLToPath(new URL("./fixtures/tile.png", import.meta.url));
const TILE_PATH = /^\/e2e\/(\d+)\/(\d+)\/(\d+)\.png$/u;

interface Tile {
  z: number;
  x: number;
  y: number;
}

let api: MockApi;
// 読まれたタイル（読まれた順）と、偽物を決めていない地図の要求
let tiles: Tile[];
let unexpectedMapRequests: string[];

// 地図のスタイルとタイルを偽物にする。タイルは要求された {z}/{x}/{y} を記録する
async function mockMap(page: Page) {
  tiles = [];
  unexpectedMapRequests = [];
  await page.route("https://tiles.openfreemap.org/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/styles/liberty") {
      await route.fulfill({ path: styleFile, contentType: "application/json" });
      return;
    }
    const match = TILE_PATH.exec(url.pathname);
    if (match) {
      tiles.push({ z: Number(match[1]), x: Number(match[2]), y: Number(match[3]) });
      await route.fulfill({ path: tileFile, contentType: "image/png" });
      return;
    }
    unexpectedMapRequests.push(url.href);
    await route.abort();
  });
}

const pickTitle = "この場所に釣り場を登録しますか？";

function maxZoom(): number {
  return Math.max(...tiles.map((tile) => tile.z));
}

function tileKeys(): Set<string> {
  return new Set(tiles.map((tile) => `${tile.z}/${tile.x}/${tile.y}`));
}

// タイルの読み込みが落ち着く（0.5 秒の間に新しいタイルが読まれない）まで待つ
async function waitForTilesSettled(page: Page) {
  let count = -1;
  await expect
    .poll(
      async () => {
        const previous = count;
        count = tiles.length;
        await page.waitForTimeout(500);
        return previous === count && count > 0;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
}

// 地図の canvas が出て、最初のタイルが読まれるまで待つ
async function openMap(page: Page) {
  await page.goto("/map");
  await expect(page.getByRole("heading", { level: 1, name: "地図" })).toBeVisible();
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await waitForTilesSettled(page);
}

// ピンが描かれるまで待つ。地図は描き終えるたび（idle）に、描かれているピンの数を地図の要素の
// data-rendered-spots に書く（src/map/MapCanvas.tsx）。ピンを描く前に押すと何も起きないので、押す前に待つ
async function waitForPins(page: Page, count: number) {
  await expect(page.locator("[data-rendered-spots]")).toHaveAttribute(
    "data-rendered-spots",
    String(count),
    { timeout: 15_000 },
  );
}

// 地図の真ん中からずらした点（canvas の中の位置）
async function canvasPoint(page: Page, dx: number, dy: number) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  if (!box) {
    throw new Error("地図の canvas がない");
  }
  return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy };
}

// CDP で指の動きを送る（要確認 C-F11）。points は指ごとの [始めの点, 終わりの点]
async function swipe(
  page: Page,
  points: [{ x: number; y: number }, { x: number; y: number }][],
  steps = 8,
) {
  const cdp = await page.context().newCDPSession(page);
  const at = (step: number) =>
    points.map(([from, to], id) => ({
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
      id,
    }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  for (let step = 1; step <= steps; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(step) });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

function desktopOnly() {
  test.skip(test.info().project.name !== "chromium", "パソコンの大きさだけで動かす");
}

function mobileOnly() {
  test.skip(test.info().project.name !== "mobile", "スマホの大きさ（Pixel 7）だけで動かす");
}

test.beforeEach(async ({ page }) => {
  api = await mockApi(page);
  await api.json("GET", "/api/me", member);
  await api.json("GET", "/api/spots", spots);
  // ピンから移った先の SCR-07 が読む API
  await api.json("GET", `/api/spots/${spotId}`, detail);
  await api.json("GET", `/api/catches?spotId=${spotId}`, noCatches);
  await api.json("GET", `/api/spots/${spotId}/changes`, noChanges);
  await mockMap(page);
});

test.afterEach(() => {
  expectNoUnexpectedApiCalls(api);
  expect(unexpectedMapRequests, "偽物を決めていない地図の要求").toEqual([]);
});

test("E2E-FT-01: 地図の真ん中のピンをクリックすると、釣り場の詳細に移る", async ({ page }) => {
  desktopOnly();
  await openMap(page);

  // ピンが描かれてから、1 回だけクリックする（押し直さない。描く前のクリックで通らないように）
  await waitForPins(page, 1);
  await page.locator(".maplibregl-canvas").click();
  await expect(page).toHaveURL(new RegExp(`/spots/${spotId}$`, "u"));
  await expect(page.getByRole("heading", { level: 1, name: "セブの真ん中の桟橋" })).toBeVisible();
});

test("E2E-FT-02: ピンのない所をクリックし「ここに登録する」で、釣り場の登録に緯度・経度が渡る", async ({
  page,
}) => {
  desktopOnly();
  await openMap(page);

  const point = await canvasPoint(page, -150, 80);
  await expect(async () => {
    await page.mouse.click(point.x, point.y);
    await expect(page.getByRole("heading", { name: pickTitle })).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });

  const confirm = page.getByRole("region", { name: pickTitle });
  // 真ん中（緯度 10.35・経度 123.75）より西（経度が小さい）・南（緯度が小さい）
  const text = (await confirm.textContent()) ?? "";
  const lat = Number(/緯度: (-?[\d.]+)/u.exec(text)?.[1]);
  const lng = Number(/経度: (-?[\d.]+)/u.exec(text)?.[1]);
  expect(lat).toBeLessThan(10.35);
  expect(lng).toBeLessThan(123.75);

  await confirm.getByRole("button", { name: "ここに登録する" }).click();

  await expect(page).toHaveURL(/\/spots\/new\?lat=[-\d.]+&lng=[-\d.]+$/u);
  const url = new URL(page.url());
  expect(Number(url.searchParams.get("lat"))).toBe(lat);
  expect(Number(url.searchParams.get("lng"))).toBe(lng);
  await expect(page.getByRole("heading", { level: 1, name: "釣り場の登録" })).toBeVisible();
  await expect(page.getByLabel("緯度")).toHaveValue(String(lat));
  await expect(page.getByLabel("経度")).toHaveValue(String(lng));
});

test("E2E-FT-03: スマホの大きさで、地図の真ん中のピンをタップすると、釣り場の詳細に移る", async ({
  page,
}) => {
  mobileOnly();
  await openMap(page);

  // ピンが描かれてから、1 回だけタップする（E2E-FT-01 と同じ）
  await waitForPins(page, 1);
  await page.locator(".maplibregl-canvas").tap();
  await expect(page).toHaveURL(new RegExp(`/spots/${spotId}$`, "u"));
  await expect(page.getByRole("heading", { level: 1, name: "セブの真ん中の桟橋" })).toBeVisible();
});

test("E2E-FT-07: 地図の出典が、畳まれずに右下に出る（パソコンとスマホ）", async ({ page }) => {
  await openMap(page);

  const attribution = page.locator(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib");
  await expect(attribution).toBeVisible();
  await expect(attribution).not.toHaveClass(/maplibregl-compact/u);
  // ボタンを押さなくても文字が見える
  await expect(attribution.getByText("E2E の地図の出典")).toBeVisible();
});

test("E2E-FT-08: パソコンで、ボタン・ホイールで拡大し、ドラッグで移動できる", async ({ page }) => {
  desktopOnly();
  await openMap(page);
  const pickHeading = page.getByRole("heading", { name: pickTitle });

  // ① 拡大のボタン
  const firstZoom = maxZoom();
  await page.getByRole("button", { name: "拡大" }).click();
  await expect.poll(maxZoom).toBeGreaterThan(firstZoom);
  await waitForTilesSettled(page);
  await expect(pickHeading).toHaveCount(0);

  // ② マウスのホイール
  const secondZoom = maxZoom();
  const center = await canvasPoint(page, 0, 0);
  await page.mouse.move(center.x, center.y);
  await page.mouse.wheel(0, -600);
  await expect.poll(maxZoom).toBeGreaterThan(secondZoom);
  await waitForTilesSettled(page);
  await expect(pickHeading).toHaveCount(0);

  // ③ ドラッグ（クリックにならない）
  const before = tileKeys();
  const zoom = maxZoom();
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 300, center.y - 200, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() =>
      tiles.some((tile) => tile.z === zoom && !before.has(`${tile.z}/${tile.x}/${tile.y}`)),
    )
    .toBe(true);
  await expect(pickHeading).toHaveCount(0);
});

test("E2E-FT-09: スマホで、ボタン・2 本指で拡大し、1 本指で移動できる", async ({ page }) => {
  mobileOnly();
  await openMap(page);
  const pickHeading = page.getByRole("heading", { name: pickTitle });

  // ① 拡大のボタンをタップ
  const firstZoom = maxZoom();
  await page.getByRole("button", { name: "拡大" }).tap();
  await expect.poll(maxZoom).toBeGreaterThan(firstZoom);
  await waitForTilesSettled(page);
  await expect(pickHeading).toHaveCount(0);

  // ② 1 本指でドラッグ（長押しにならないよう、すぐ動かす）
  const center = await canvasPoint(page, 0, 0);
  const before = tileKeys();
  const zoom = maxZoom();
  await swipe(page, [[center, { x: center.x - 150, y: center.y - 150 }]]);
  await expect
    .poll(() =>
      tiles.some((tile) => tile.z === zoom && !before.has(`${tile.z}/${tile.x}/${tile.y}`)),
    )
    .toBe(true);
  await waitForTilesSettled(page);
  await expect(pickHeading).toHaveCount(0);

  // ③ 2 本指で広げる（ピンチ）
  const secondZoom = maxZoom();
  await swipe(page, [
    [
      { x: center.x - 20, y: center.y },
      { x: center.x - 150, y: center.y },
    ],
    [
      { x: center.x + 20, y: center.y },
      { x: center.x + 150, y: center.y },
    ],
  ]);
  await expect.poll(maxZoom).toBeGreaterThan(secondZoom);
  await expect(pickHeading).toHaveCount(0);
});
