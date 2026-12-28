import { expect, test } from "@playwright/test";
import type { CatchItem, CatchListResponse, MeResponse } from "../shared/api";
import { expectNoUnexpectedApiCalls, mockApi, type MockApi } from "./fixtures/mock-api";

// E2E-FT-05（詳細設計 features.md §6.3）: FR-013 の受入基準「投稿が 50 件あるとき、最初の表示は 20 件で、
// 下までスクロールすると次の 20 件が出る」。画面の API は偽物の応答にする（ログインした状態の E2E は U-05）

const member: MeResponse = { status: "ok", displayName: "太郎", onboarded: true, isAdmin: false };

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

// n 件目（1 が一番新しい）
function catchItem(n: number): CatchItem {
  return {
    id: uuid(n),
    spot: { id: uuid(1000 + n), name: `釣り場${n}` },
    authorName: "花子",
    caughtOn: "2026-12-27",
    species: "アジ",
    sizeText: "25cm",
    count: 3,
    body: `${n} 件目の釣果`,
    createdAt: Date.UTC(2026, 11, 27, 0, 0) - n * 60_000,
    isMine: false,
    hidden: false,
    spotHidden: false,
  };
}

function page(from: number, to: number, nextCursor: string | null): CatchListResponse {
  const catches: CatchItem[] = [];
  for (let n = from; n <= to; n += 1) {
    catches.push(catchItem(n));
  }
  return { status: "ok", catches, nextCursor };
}

const cursor20 = `${catchItem(20).createdAt}_${uuid(20)}`;
const cursor40 = `${catchItem(40).createdAt}_${uuid(40)}`;

let api: MockApi;

test.beforeEach(async ({ page: browserPage }) => {
  api = await mockApi(browserPage);
  await api.json("GET", "/api/me", member);
  // クエリのない 1 ページ目（"?" のない path はパスだけで比べるので、先に登録して続きの偽物を優先させる）
  await api.json("GET", "/api/catches", page(1, 20, cursor20));
  await api.json("GET", `/api/catches?cursor=${cursor20}`, page(21, 40, cursor40));
  await api.json("GET", `/api/catches?cursor=${cursor40}`, page(41, 50, null));
});

test.afterEach(() => {
  expectNoUnexpectedApiCalls(api);
});

test("E2E-FT-05: 50 件のとき、最初は 20 件、下までスクロールすると 40 件、さらに 50 件", async ({
  page: browserPage,
}) => {
  const cards = browserPage.getByRole("article");
  // 画面のいちばん下までスクロールする（ホイールを大きく回す）
  const scrollToBottom = async () => {
    await browserPage.mouse.move(200, 200);
    await browserPage.mouse.wheel(0, 1_000_000);
  };

  await browserPage.goto("/");

  await expect(browserPage.getByRole("heading", { level: 1, name: "タイムライン" })).toBeVisible();
  await expect(cards).toHaveCount(20);
  await expect(cards.last()).toContainText("釣り場20");

  await scrollToBottom();
  await expect(cards).toHaveCount(40);
  await expect(cards.nth(20)).toContainText("釣り場21");

  await scrollToBottom();
  await expect(cards).toHaveCount(50);
  await expect(cards.last()).toContainText("釣り場50");
  // 最後のページを読んだら「もっと見る」は消える
  await expect(browserPage.getByRole("button", { name: "もっと見る" })).toHaveCount(0);
});
