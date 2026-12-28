import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatchItem, CatchListResponse, CreatedResponse } from "../../shared/api";
import { manilaToday } from "../../shared/date";
import { apiRequest, originOf, resetAuthTables, signIn } from "../../test/auth-helpers";
import {
  countFeatureRows,
  insertCatch,
  insertReport,
  insertSpot,
  insertUser,
  resetFeatureTables,
} from "../../test/feature-helpers";
import { app } from "../app";
import { type CatchListOptions, catchListQuery } from "./catches";

// 釣果の API（API-020・021・023）の UT（詳細設計 features.md §6.1 UT-FT-007・040〜050）。
// 保存の確認は D1 を直接読む。テストのアドレスは @example.com だけ（HNS-043 (5)）。
// 今日・明日は manilaToday(new Date()) から作る（Worker の UT では時計を止めない。§6）。

const MEMBER = "member@example.com";
const ADMIN = "admin@example.com";
const OTHER = "other@example.com";
const DAY_MS = 24 * 60 * 60 * 1000;
const MISSING_ID = "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f";

interface CatchRow {
  id: string;
  spot_id: string;
  user_id: string;
  caught_on: string;
  species: string | null;
  size_text: string | null;
  count: number | null;
  body: string | null;
  created_at: number;
  updated_at: number;
  hidden_at: number | null;
  hidden_by: string | null;
}

function today(): string {
  return manilaToday(new Date());
}

function tomorrow(): string {
  return manilaToday(new Date(Date.now() + DAY_MS));
}

// ログインして同意した状態にし、Cookie と user.id を返す。
// signIn の Google の sub は既定で同じなので、メンバーと運営者を同じテストで使うときは sub を分ける
async function login(email: string, displayName: string) {
  const { cookie } = await signIn(env, email, { sub: `google-sub-${email}` });
  await env.DB.prepare("UPDATE user SET display_name = ?, terms_accepted_at = ? WHERE email = ?")
    .bind(displayName, Date.now(), email)
    .run();
  const row = await env.DB.prepare("SELECT id FROM user WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();
  return { cookie, userId: row?.id ?? "" };
}

async function catchRow(id: string): Promise<CatchRow | null> {
  return env.DB.prepare("SELECT * FROM catch_post WHERE id = ?").bind(id).first<CatchRow>();
}

function listCatches(cookie: string, query = "") {
  return apiRequest(env, `/api/catches${query}`, { cookie });
}

async function listJson(cookie: string, query = ""): Promise<CatchListResponse> {
  const response = await listCatches(cookie, query);
  expect(response.status).toBe(200);
  return response.json<CatchListResponse>();
}

function postCatch(cookie: string, body: unknown) {
  return apiRequest(env, "/api/catches", {
    method: "POST",
    cookie,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function deleteCatch(cookie: string, id: string, headers: Record<string, string> = {}) {
  return apiRequest(env, `/api/catches/${id}`, { method: "DELETE", cookie, headers });
}

beforeEach(async () => {
  await resetFeatureTables();
  await resetAuthTables();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-FT-007: 一覧の問い合わせが索引を使う（タイムライン・釣り場ごとの釣果）", () => {
  async function planOf(options: CatchListOptions): Promise<string> {
    const query = catchListQuery(drizzle(env.DB), options).toSQL();
    const { results } = await env.DB.prepare(`EXPLAIN QUERY PLAN ${query.sql}`)
      .bind(...query.params)
      .all<{ detail: string }>();
    return results.map((row) => row.detail).join("\n");
  }

  const cursor = { at: 1767000000000, id: MISSING_ID };

  it.each([
    ["メンバー・1 ページ目", { seeHidden: false, spotId: null, cursor: null }],
    ["メンバー・続き", { seeHidden: false, spotId: null, cursor }],
    ["運営者・1 ページ目", { seeHidden: true, spotId: null, cursor: null }],
    ["運営者・続き", { seeHidden: true, spotId: null, cursor }],
  ] as const)(
    "タイムライン（%s）は catch_post_created_idx を使い、並べ替えの一時の表を作らない",
    async (_label, options) => {
      const plan = await planOf(options);

      expect(plan).toContain("catch_post_created_idx");
      expect(plan).not.toContain("USE TEMP B-TREE");
    },
  );

  it.each([
    ["メンバー・1 ページ目", { seeHidden: false, spotId: MISSING_ID, cursor: null }],
    ["メンバー・続き", { seeHidden: false, spotId: MISSING_ID, cursor }],
    ["運営者・1 ページ目", { seeHidden: true, spotId: MISSING_ID, cursor: null }],
    ["運営者・続き", { seeHidden: true, spotId: MISSING_ID, cursor }],
  ] as const)(
    "釣り場ごとの釣果（%s）は catch_post_spot_created_idx を使い、並べ替えの一時の表を作らない",
    async (_label, options) => {
      const plan = await planOf(options);

      expect(plan).toContain("catch_post_spot_created_idx");
      expect(plan).not.toContain("USE TEMP B-TREE");
    },
  );
});

describe("UT-FT-040: API-021 の正常系", () => {
  it("全項目あり（本文に \\r\\n）: 201 と id。行の値が正規化され、直後の API-020 の 1 件目がこの投稿", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotId = await insertSpot({ name: "Moalboal の桟橋" });
    const before = Date.now();

    const response = await postCatch(cookie, {
      spotId,
      caughtOn: today(),
      species: " アジ ",
      sizeText: "25cm",
      count: 3,
      body: "朝まずめに\r\n釣れた\r最高",
    });

    expect(response.status).toBe(201);
    const created = await response.json<CreatedResponse>();
    expect(created).toEqual({ status: "ok", id: expect.any(String) as string });
    const row = await catchRow(created.id);
    expect(row).toEqual({
      id: created.id,
      spot_id: spotId,
      user_id: userId,
      caught_on: today(),
      species: "アジ",
      size_text: "25cm",
      count: 3,
      body: "朝まずめに\n釣れた\n最高",
      created_at: expect.any(Number) as number,
      updated_at: expect.any(Number) as number,
      hidden_at: null,
      hidden_by: null,
    });
    expect(row?.created_at).toBeGreaterThanOrEqual(before);
    expect(row?.updated_at).toBe(row?.created_at);

    // FR-010「すぐタイムラインに出る」
    await insertCatch({ spotId, userId, createdAt: new Date(before - 60_000) });
    const list = await listJson(cookie);
    expect(list.catches).toHaveLength(2);
    expect(list.catches[0]).toEqual<CatchItem>({
      id: created.id,
      spot: { id: spotId, name: "Moalboal の桟橋" },
      authorName: "太郎",
      caughtOn: today(),
      species: "アジ",
      sizeText: "25cm",
      count: 3,
      body: "朝まずめに\n釣れた\n最高",
      createdAt: row?.created_at ?? 0,
      isMine: true,
      hidden: false,
      spotHidden: false,
    });
  });

  it("必須だけ: 任意の項目は空（null）で保存される", async () => {
    const { cookie } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();

    const response = await postCatch(cookie, { spotId, caughtOn: "2026-01-01" });

    expect(response.status).toBe(201);
    const { id } = await response.json<CreatedResponse>();
    expect(await catchRow(id)).toMatchObject({
      spot_id: spotId,
      caught_on: "2026-01-01",
      species: null,
      size_text: null,
      count: null,
      body: null,
    });
  });

  it("空の文字・null の任意の項目も空で保存される", async () => {
    const { cookie } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();

    const response = await postCatch(cookie, {
      spotId,
      caughtOn: today(),
      species: "",
      sizeText: "  ",
      count: null,
      body: "\r\n",
      unknownField: "無視する",
    });

    expect(response.status).toBe(201);
    const { id } = await response.json<CreatedResponse>();
    expect(await catchRow(id)).toMatchObject({
      species: null,
      size_text: null,
      count: null,
      body: null,
    });
  });
});

describe("UT-FT-041: API-021 の異常系（入力の規則）", () => {
  const valid = () => ({ caughtOn: today(), species: "アジ", count: 3, body: "釣れた" });

  // 正しい本文に重ねる値（spotId は入れた釣り場の ID。undefined の項目は JSON に入らない＝項目なし）
  it.each<[string, (spotId: string) => Record<string, unknown>]>([
    // FR-010 の受入基準
    ["釣り場なし", () => ({ spotId: undefined })],
    ["釣った日なし", () => ({ caughtOn: undefined })],
    ["本文 501 文字", () => ({ body: "a".repeat(501) })],
    // 500 文字の内側で 1,501 バイト
    ["本文 1,501 バイト", () => ({ body: "あ".repeat(499) + "\u{1F41F}" })],
    ["種類 51 文字", () => ({ species: "a".repeat(51) })],
    ["大きさに改行", () => ({ sizeText: "25\ncm" })],
    ["数 0", () => ({ count: 0 })],
    ["数 1000", () => ({ count: 1000 })],
    ["数 1.5", () => ({ count: 1.5 })],
    ['数 "3"', () => ({ count: "3" })],
    ["釣った日が明日", () => ({ caughtOn: tomorrow() })],
    ["釣った日が 2026-02-29", () => ({ caughtOn: "2026-02-29" })],
    ["spotId が UUID の形でない", (spotId) => ({ spotId: `${spotId}x` })],
    ["spotId が大文字の UUID", (spotId) => ({ spotId: spotId.toUpperCase() })],
  ])("%s は 400 invalid_input。行が増えない", async (_label, override) => {
    const { cookie } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();

    const response = await postCatch(cookie, { spotId, ...valid(), ...override(spotId) });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await countFeatureRows("catch_post")).toBe(0);
  });

  it.each([
    ["読めない JSON", "{spotId:"],
    ["配列", "[]"],
    ["null", "null"],
  ])("本文が %s は 400 invalid_input。行が増えない", async (_label, body) => {
    const { cookie } = await login(MEMBER, "太郎");

    const response = await postCatch(cookie, body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await countFeatureRows("catch_post")).toBe(0);
  });
});

describe("UT-FT-042: API-021 の境界値", () => {
  it.each([
    ["本文 500 文字（改行入り）", { body: `${"a".repeat(249)}\n${"b".repeat(250)}` }],
    ["本文 1,500 バイト", { body: "あ".repeat(500) }],
    ["種類・大きさ 50 文字", { species: "a".repeat(50), sizeText: "b".repeat(50) }],
    ["数 1", { count: 1 }],
    ["数 999", { count: 999 }],
    ["釣った日が今日", {}],
  ])("%s は 201", async (_label, extra) => {
    const { cookie } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();

    const response = await postCatch(cookie, { spotId, caughtOn: today(), ...extra });

    expect(response.status).toBe(201);
    const { id } = await response.json<CreatedResponse>();
    expect(await catchRow(id)).toMatchObject({ spot_id: spotId, ...toColumns(extra) });
  });

  function toColumns(extra: Record<string, unknown>): Record<string, unknown> {
    const columns: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(extra)) {
      columns[key === "sizeText" ? "size_text" : key] = value;
    }
    return columns;
  }
});

describe("UT-FT-043: API-021 の対象の釣り場がない・非表示", () => {
  it.each([
    ["メンバー", MEMBER],
    ["運営者", ADMIN],
  ])("%s: ない釣り場・非表示の釣り場は 400。行が増えない", async (_label, email) => {
    const { cookie, userId } = await login(email, "テスト");
    const hiddenSpotId = await insertSpot({ hiddenAt: new Date(), hiddenBy: userId });

    for (const spotId of [MISSING_ID, hiddenSpotId]) {
      const response = await postCatch(cookie, { spotId, caughtOn: today() });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    }
    expect(await countFeatureRows("catch_post")).toBe(0);
  });
});

describe("UT-FT-044: API-020 のページング（FR-013）", () => {
  it("50 件（うち 3 件は同じ時刻で 1・2 ページ目の境目をまたぐ）: 20・20・10 件。新しい順で、同じ時刻は id の大きい順。重なり・抜けがない", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();
    const base = Date.now() - DAY_MS;
    const inserted: { id: string; at: number }[] = [];
    for (let index = 0; index < 50; index += 1) {
      // 29・30・31 番目は同じ時刻。新しい順で 19〜21 件目に並び、1・2 ページ目の境目をまたぐ
      // （続きの条件が時刻だけだと、2 ページ目で 21 件目が抜ける）
      const at = index >= 29 && index <= 31 ? base + 30_000 : base + index * 1000;
      const id = await insertCatch({ spotId, userId, createdAt: new Date(at) });
      inserted.push({ id, at });
    }
    const expected = [...inserted]
      .sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1))
      .map((row) => row.id);

    const first = await listJson(cookie);
    expect(first.catches).toHaveLength(20);
    expect(first.nextCursor).not.toBeNull();
    const second = await listJson(cookie, `?cursor=${first.nextCursor ?? ""}`);
    expect(second.catches).toHaveLength(20);
    expect(second.nextCursor).not.toBeNull();
    const third = await listJson(cookie, `?cursor=${second.nextCursor ?? ""}`);
    expect(third.catches).toHaveLength(10);
    expect(third.nextCursor).toBeNull();

    const ids = [...first.catches, ...second.catches, ...third.catches].map((item) => item.id);
    expect(ids).toEqual(expected);
    // 同じ時刻の 3 件が、1 ページ目の最後の 2 件と 2 ページ目の最初の 1 件になっている
    expect(
      [first.catches[18], first.catches[19], second.catches[0]].map((item) => item?.createdAt),
    ).toEqual([base + 30_000, base + 30_000, base + 30_000]);
    // 続きの印は、そのページの最後の (時刻, id)
    const last = first.catches.at(-1);
    expect(first.nextCursor).toBe(`${last?.createdAt}_${last?.id}`);
  });

  it("ちょうど 20 件なら nextCursor は null。0 件なら空の一覧", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    expect(await listJson(cookie)).toEqual({ status: "ok", catches: [], nextCursor: null });

    const spotId = await insertSpot();
    for (let index = 0; index < 20; index += 1) {
      await insertCatch({ spotId, userId, createdAt: new Date(Date.now() - index * 1000) });
    }
    const page = await listJson(cookie);
    expect(page.catches).toHaveLength(20);
    expect(page.nextCursor).toBeNull();
  });

  it("知らないクエリは無視する", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();
    await insertCatch({ spotId, userId });

    const page = await listJson(cookie, "?foo=bar");

    expect(page.catches).toHaveLength(1);
  });
});

describe("UT-FT-045: API-020 の応答の項目", () => {
  it("釣り場・表示名・isMine。user_id・メールアドレスは応答のどこにもない", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const otherId = await insertUser(OTHER, "次郎");
    const spotId = await insertSpot({ name: "桟橋" });
    const mine = await insertCatch({
      spotId,
      userId,
      createdAt: new Date(Date.now() - 2000),
      species: "アジ",
      sizeText: "25cm",
      count: 3,
      body: "本文",
    });
    const others = await insertCatch({ spotId, userId: otherId, createdAt: new Date() });

    const response = await listCatches(cookie);
    const text = await response.text();
    const page = JSON.parse(text) as CatchListResponse;

    expect(page.catches.map((item) => [item.id, item.authorName, item.isMine])).toEqual([
      [others, "次郎", false],
      [mine, "太郎", true],
    ]);
    expect(page.catches[1]).toMatchObject({
      spot: { id: spotId, name: "桟橋" },
      caughtOn: "2026-12-28",
      species: "アジ",
      sizeText: "25cm",
      count: 3,
      body: "本文",
    });
    expect(Object.keys(page.catches[0] ?? {}).sort()).toEqual(
      [
        "id",
        "spot",
        "authorName",
        "caughtOn",
        "species",
        "sizeText",
        "count",
        "body",
        "createdAt",
        "isMine",
        "hidden",
        "spotHidden",
      ].sort(),
    );
    for (const secret of [userId, otherId, MEMBER, OTHER]) {
      expect(text).not.toContain(secret);
    }
  });

  it("表示名のない投稿者は authorName が null", async () => {
    const { cookie } = await login(MEMBER, "太郎");
    const otherId = await insertUser(OTHER);
    await env.DB.prepare("UPDATE user SET display_name = NULL WHERE id = ?").bind(otherId).run();
    const spotId = await insertSpot();
    await insertCatch({ spotId, userId: otherId });

    const page = await listJson(cookie);

    expect(page.catches[0]?.authorName).toBeNull();
  });
});

describe("UT-FT-046: API-020 の非表示（FR-032）", () => {
  async function seed(adminId: string, authorId: string) {
    const visibleSpot = await insertSpot({ name: "表示中" });
    const hiddenSpot = await insertSpot({
      name: "非表示",
      hiddenAt: new Date(),
      hiddenBy: adminId,
    });
    const now = Date.now();
    const visible = await insertCatch({
      spotId: visibleSpot,
      userId: authorId,
      createdAt: new Date(now - 3000),
    });
    const hiddenCatch = await insertCatch({
      spotId: visibleSpot,
      userId: authorId,
      createdAt: new Date(now - 2000),
      hiddenAt: new Date(),
      hiddenBy: adminId,
    });
    const onHiddenSpot = await insertCatch({
      spotId: hiddenSpot,
      userId: authorId,
      createdAt: new Date(now - 1000),
    });
    return { visible, hiddenCatch, onHiddenSpot };
  }

  it("メンバーには表示中の 1 件だけ（hidden・spotHidden は false）。運営者には 3 件と、それぞれの状態", async () => {
    const member = await login(MEMBER, "太郎");
    const admin = await login(ADMIN, "運営");
    const ids = await seed(admin.userId, member.userId);

    const memberPage = await listJson(member.cookie);
    expect(
      memberPage.catches.map((item) => [item.id, item.hidden, item.spotHidden, item.isMine]),
    ).toEqual([[ids.visible, false, false, true]]);

    const adminPage = await listJson(admin.cookie);
    expect(
      adminPage.catches.map((item) => [item.id, item.hidden, item.spotHidden, item.isMine]),
    ).toEqual([
      [ids.onHiddenSpot, false, true, false],
      [ids.hiddenCatch, true, false, false],
      [ids.visible, false, false, false],
    ]);
  });
});

describe("UT-FT-047: API-020 の釣り場ごとの釣果", () => {
  it("spotId で絞ると、その釣り場の釣果だけ", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotA = await insertSpot({ name: "A" });
    const spotB = await insertSpot({ name: "B" });
    const a1 = await insertCatch({ spotId: spotA, userId, createdAt: new Date(Date.now() - 2000) });
    await insertCatch({ spotId: spotB, userId, createdAt: new Date(Date.now() - 1000) });
    const a2 = await insertCatch({ spotId: spotA, userId, createdAt: new Date() });

    const page = await listJson(cookie, `?spotId=${spotA}`);

    expect(page.catches.map((item) => item.id)).toEqual([a2, a1]);
    expect(page.nextCursor).toBeNull();
  });

  it("釣り場ごとでも 20 件ずつ、続きの印で次のページを読む", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotA = await insertSpot();
    const spotB = await insertSpot();
    for (let index = 0; index < 21; index += 1) {
      await insertCatch({ spotId: spotA, userId, createdAt: new Date(Date.now() - index * 1000) });
    }
    await insertCatch({ spotId: spotB, userId, createdAt: new Date(Date.now() - 100_000) });

    const first = await listJson(cookie, `?spotId=${spotA}`);
    const second = await listJson(cookie, `?spotId=${spotA}&cursor=${first.nextCursor ?? ""}`);

    expect(first.catches).toHaveLength(20);
    expect(second.catches).toHaveLength(1);
    expect(second.catches[0]?.spot.id).toBe(spotA);
    expect(second.nextCursor).toBeNull();
  });

  it.each([
    ["ない釣り場", () => MISSING_ID],
    ["UUID の形でない spotId", () => "abc"],
    ["空の spotId", () => ""],
  ])("%s は 404 not_found", async (_label, makeId) => {
    const { cookie } = await login(MEMBER, "太郎");

    const response = await listCatches(cookie, `?spotId=${makeId()}`);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });

  it("非表示の釣り場: メンバーは 404、運営者はその釣り場の釣果を読める（spotHidden: true）", async () => {
    const member = await login(MEMBER, "太郎");
    const admin = await login(ADMIN, "運営");
    const spotId = await insertSpot({ hiddenAt: new Date(), hiddenBy: admin.userId });
    const catchId = await insertCatch({ spotId, userId: member.userId });

    const memberResponse = await listCatches(member.cookie, `?spotId=${spotId}`);
    expect(memberResponse.status).toBe(404);
    expect(await memberResponse.json()).toEqual({ status: "error", code: "not_found" });

    const adminPage = await listJson(admin.cookie, `?spotId=${spotId}`);
    expect(adminPage.catches.map((item) => [item.id, item.spotHidden])).toEqual([[catchId, true]]);
  });

  it.each([
    ["1_x", "?cursor=1_x"],
    ["空", "?cursor="],
    ["釣り場ごとで 1_x", `?spotId=${MISSING_ID}&cursor=1_x`],
    // spotId も cursor も形が違うときは、cursor を先に確かめて 400
    ["形の違う spotId と 1_x", "?spotId=abc&cursor=1_x"],
  ])("続きの印が %s は 400 invalid_input", async (_label, query) => {
    const { cookie } = await login(MEMBER, "太郎");

    const response = await listCatches(cookie, query);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
  });
});

describe("UT-FT-048: API-023 の正常系（FR-011）", () => {
  it("自分の投稿を消すと 200。行がなくなり、その投稿への通報の行は残る", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const spotId = await insertSpot();
    const catchId = await insertCatch({ spotId, userId });
    const keep = await insertCatch({ spotId, userId });
    const reportId = await insertReport({ targetType: "catch", targetId: catchId, spotId });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(await catchRow(catchId)).toBeNull();
    expect(await catchRow(keep)).not.toBeNull();
    const report = await env.DB.prepare("SELECT target_id FROM report WHERE id = ?")
      .bind(reportId)
      .first<{ target_id: string }>();
    expect(report).toEqual({ target_id: catchId });
  });

  it("本文があっても無視して消す", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const catchId = await insertCatch({ spotId: await insertSpot(), userId });

    const response = await apiRequest(env, `/api/catches/${catchId}`, {
      method: "DELETE",
      cookie,
      body: JSON.stringify({ anything: true }),
    });

    expect(response.status).toBe(200);
    expect(await catchRow(catchId)).toBeNull();
  });

  it("運営者は、非表示にした自分の投稿も消せる", async () => {
    const { cookie, userId } = await login(ADMIN, "運営");
    const spotId = await insertSpot({ hiddenAt: new Date(), hiddenBy: userId });
    const catchId = await insertCatch({ spotId, userId, hiddenAt: new Date(), hiddenBy: userId });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(200);
    expect(await catchRow(catchId)).toBeNull();
  });
});

describe("UT-FT-049: API-023 の他人の投稿（NFR-002 (2)）", () => {
  it.each([
    ["メンバー", MEMBER],
    ["運営者", ADMIN],
  ])("%s が他人の投稿を消すと 403 forbidden。行が残る", async (_label, email) => {
    const { cookie } = await login(email, "テスト");
    const otherId = await insertUser(OTHER, "次郎");
    const catchId = await insertCatch({ spotId: await insertSpot(), userId: otherId });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
    expect(await catchRow(catchId)).not.toBeNull();
  });

  it("運営者が、非表示の他人の投稿を消すと 403 forbidden（運営者には見えている）", async () => {
    const { cookie, userId } = await login(ADMIN, "運営");
    const otherId = await insertUser(OTHER, "次郎");
    const catchId = await insertCatch({
      spotId: await insertSpot(),
      userId: otherId,
      hiddenAt: new Date(),
      hiddenBy: userId,
    });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(403);
    expect(await catchRow(catchId)).not.toBeNull();
  });
});

describe("UT-FT-050: API-023 の異常系", () => {
  it.each([
    ["ない ID", () => MISSING_ID],
    ["UUID の形でない ID", () => "abc"],
  ])("%s は 404 not_found", async (_label, makeId) => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    await insertCatch({ spotId: await insertSpot(), userId });

    const response = await deleteCatch(cookie, makeId());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
    expect(await countFeatureRows("catch_post")).toBe(1);
  });

  it("メンバーの、非表示にされた自分の投稿は 404。行が残る", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const adminId = await insertUser(ADMIN, "運営");
    const catchId = await insertCatch({
      spotId: await insertSpot(),
      userId,
      hiddenAt: new Date(),
      hiddenBy: adminId,
    });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
    expect(await catchRow(catchId)).not.toBeNull();
  });

  it("メンバーの、非表示の釣り場にある自分の投稿は 404。行が残る", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const adminId = await insertUser(ADMIN, "運営");
    const spotId = await insertSpot({ hiddenAt: new Date(), hiddenBy: adminId });
    const catchId = await insertCatch({ spotId, userId });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(404);
    expect(await catchRow(catchId)).not.toBeNull();
  });

  it("メンバーの、非表示の他人の投稿は 404（403 ではない。あることを見せない）", async () => {
    const { cookie } = await login(MEMBER, "太郎");
    const otherId = await insertUser(OTHER, "次郎");
    const catchId = await insertCatch({
      spotId: await insertSpot(),
      userId: otherId,
      hiddenAt: new Date(),
    });

    const response = await deleteCatch(cookie, catchId);

    expect(response.status).toBe(404);
    expect(await catchRow(catchId)).not.toBeNull();
  });

  it("Content-Type なしは 415 invalid_input。行が残る", async () => {
    const { cookie, userId } = await login(MEMBER, "太郎");
    const catchId = await insertCatch({ spotId: await insertSpot(), userId });

    const response = await app.request(
      `/api/catches/${catchId}`,
      { method: "DELETE", headers: { Origin: originOf(env), Cookie: cookie } },
      env,
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await catchRow(catchId)).not.toBeNull();
  });
});
