import { expect, test } from "@playwright/test";
import type {
  CatchListResponse,
  MeResponse,
  SpotChangesResponse,
  SpotDetailResponse,
} from "../shared/api";
import { expectNoUnexpectedApiCalls, mockApi, type MockApi } from "./fixtures/mock-api";

// E2E-FT-04（詳細設計 features.md §6.3）: FR-026 の受入基準「SNS の情報の値の横に「SNS の情報」と元の投稿への
// リンクが出て、押すと新しいタブで開く」。画面の API は偽物の応答にする（ログインした状態の E2E は U-05）。
// 行き先の Facebook の URL も、外のサイトに頼らないよう context.route で小さなページに置き換える

const member: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };

const spotId = "00000000-0000-4000-8000-000000000001";
const snsUrl = "https://www.facebook.com/groups/cebu-fishing/posts/123";

const detail: SpotDetailResponse = {
  status: "ok",
  spot: {
    id: spotId,
    name: "Moalboal の桟橋",
    lat: 9.9426,
    lng: 123.3962,
    createdByName: "太郎",
    createdAt: Date.UTC(2026, 11, 20),
    version: Date.UTC(2026, 11, 27),
    hidden: false,
    fee: {
      status: "unknown",
      note: null,
      source: null,
      sourceNote: null,
      sourceUrl: null,
      checkedOn: null,
      updatedByName: null,
    },
    fishing: {
      status: "banned",
      note: "海洋保護区",
      source: "sns",
      sourceNote: "Facebook のグループ",
      sourceUrl: snsUrl,
      checkedOn: "2026-12-20",
      updatedByName: "花子",
    },
  },
};

const noCatches: CatchListResponse = { status: "ok", catches: [], nextCursor: null };
const noChanges: SpotChangesResponse = { status: "ok", changes: [], nextCursor: null };

let api: MockApi;

test.beforeEach(async ({ page }) => {
  api = await mockApi(page);
  await api.json("GET", "/api/me", member);
  await api.json("GET", `/api/spots/${spotId}`, detail);
  await api.json("GET", `/api/catches?spotId=${spotId}`, noCatches);
  await api.json("GET", `/api/spots/${spotId}/changes`, noChanges);
});

test.afterEach(() => {
  expectNoUnexpectedApiCalls(api);
});

test("E2E-FT-04: SNS の情報の「元の投稿を開く」で、新しいタブに保存した URL が開く", async ({
  page,
  context,
}) => {
  await context.route(snsUrl, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<!doctype html><title>SNS の投稿</title><p>SNS の投稿</p>",
    });
  });

  await page.goto(`/spots/${spotId}`);

  const fishing = page.getByRole("region", { name: "釣りの可否" });
  await expect(fishing.getByText("SNS の情報")).toBeVisible();
  const link = fishing.getByRole("link", { name: "元の投稿を開く（新しいタブ）" });
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(link).toHaveAttribute("target", "_blank");

  const [opened] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await opened.waitForLoadState();

  expect(opened.url()).toBe(snsUrl);
  // 元のタブはそのまま釣り場の詳細
  await expect(page.getByRole("heading", { level: 1, name: "Moalboal の桟橋" })).toBeVisible();
  expect(page.url()).toMatch(new RegExp(`/spots/${spotId}$`, "u"));
});
