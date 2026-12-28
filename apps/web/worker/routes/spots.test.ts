import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SpotChangesResponse,
  SpotDetailResponse,
  SpotListResponse,
  UpdateSpotResponse,
} from "../../shared/api";
import { manilaToday } from "../../shared/date";
import { SPOT_CHANGE_FIELDS } from "../../shared/domain";
import { MAX_SPOT_VERSION } from "../../shared/validation/spot";
import { apiRequest, resetAuthTables, signIn } from "../../test/auth-helpers";
import {
  beforeBatchDb,
  countFeatureRows,
  featureRowsSnapshot,
  insertSpot,
  insertUser,
  rateLimitCount,
  resetFeatureTables,
  setRateLimit,
  userIdOf,
  withAbortTrigger,
} from "../../test/feature-helpers";
import { spotChange } from "../db/schema";
import { encodeCursor } from "../lib/cursor";
import { spotChangesQuery } from "./spots";

// 釣り場の API の UT（詳細設計 features.md §6.1 UT-FT-007（変更履歴）・019〜038。API-030〜034・U-12）。
// 「保存された」「保存されない」は D1 を直接読んで確かめる。テストのアドレスは @example.com だけ（HNS-043 (5)）。

const MEMBER = "member@example.com";
const ADMIN = "admin@example.com";
const OTHER = "other@example.com";
const DAY_MS = 24 * 60 * 60 * 1000;
const MISSING_ID = "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f";

// フィリピン時間の今日・昨日・明日。モジュールを読むときに 1 回だけ作ると、テストの途中で 0 時をまたいだときに
// サーバーの今日とずれるので、各テストの前（beforeEach）に作り直す。テストの組み立て（describe の中）では使わない
let today = "";
let yesterday = "";
let tomorrow = "";

interface Login {
  cookie: string;
  userId: string;
}

// ログインして同意した状態にする。2 人目は Google の sub を変える（同じ sub だと 1 人目のアカウントになる）
async function login(email: string, displayName: string, sub: string): Promise<Login> {
  const { cookie } = await signIn(env, email, { sub });
  await env.DB.prepare("UPDATE user SET display_name = ?, terms_accepted_at = ? WHERE email = ?")
    .bind(displayName, Date.now(), email)
    .run();
  return { cookie, userId: await userIdOf(email) };
}

function loginMember(): Promise<Login> {
  return login(MEMBER, "太郎", "google-sub-member");
}

function loginAdmin(): Promise<Login> {
  return login(ADMIN, "運営", "google-sub-admin");
}

function get(cookie: string, path: string) {
  return apiRequest(env, path, { cookie });
}

function postSpot(cookie: string, body: unknown, testEnv: Env = env) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return apiRequest(testEnv, "/api/spots", { method: "POST", cookie, body: text });
}

function patchSpot(cookie: string, id: string, body: unknown, testEnv: Env = env) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return apiRequest(testEnv, `/api/spots/${id}`, { method: "PATCH", cookie, body: text });
}

interface SpotRow {
  id: string;
  name: string;
  lat: number;
  lng: number;
  fee_status: string;
  fee_note: string | null;
  fee_source: string | null;
  fee_source_note: string | null;
  fee_source_url: string | null;
  fee_checked_on: string | null;
  fee_updated_by: string | null;
  fishing_status: string;
  fishing_note: string | null;
  fishing_source: string | null;
  fishing_source_note: string | null;
  fishing_source_url: string | null;
  fishing_checked_on: string | null;
  fishing_updated_by: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
  hidden_at: number | null;
}

interface ChangeRow {
  id: string;
  spot_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  note: string | null;
  changed_by: string | null;
  changed_at: number;
}

async function spotRow(id: string): Promise<SpotRow | null> {
  return env.DB.prepare("SELECT * FROM spot WHERE id = ?").bind(id).first<SpotRow>();
}

async function requireSpotRow(id: string): Promise<SpotRow> {
  const row = await spotRow(id);
  if (row === null) {
    throw new Error("spot not found");
  }
  return row;
}

async function changeRows(spotId: string): Promise<ChangeRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM spot_change WHERE spot_id = ? ORDER BY rowid",
  )
    .bind(spotId)
    .all<ChangeRow>();
  return results;
}

async function versionOf(id: string): Promise<number> {
  return (await requireSpotRow(id)).updated_at;
}

const UNKNOWN_INFO = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
};

function updateBody(
  version: number,
  fee: object = UNKNOWN_INFO,
  fishing: object = UNKNOWN_INFO,
  note: string | null = null,
) {
  return { version, fee, fishing, note };
}

// 未確認の釣り場から 12 項目すべてを変える 2 組
function twelveFields(suffix = "a") {
  return {
    fee: {
      status: "paid",
      note: `100 PHP ${suffix}`,
      source: "sns",
      sourceNote: "FB",
      sourceUrl: `https://facebook.com/${suffix}`,
      checkedOn: today,
    },
    fishing: {
      status: "banned",
      note: `保護区 ${suffix}`,
      source: "sns",
      sourceNote: "IG",
      sourceUrl: `https://instagram.com/${suffix}`,
      checkedOn: today,
    },
  };
}

async function patchTwelve(cookie: string, id: string, version?: number, testEnv: Env = env) {
  const { fee, fishing } = twelveFields(id.slice(0, 8));
  return patchSpot(cookie, id, updateBody(version ?? (await versionOf(id)), fee, fishing), testEnv);
}

// 料金の 5 項目を変える（未確認 → 有料・メモ・看板・補足・確認日）
function fiveFeeFields() {
  return {
    status: "paid",
    note: "100 PHP",
    source: "sign",
    sourceNote: "入口",
    sourceUrl: null,
    checkedOn: today,
  };
}

beforeEach(async () => {
  const now = Date.now();
  today = manilaToday(new Date(now));
  yesterday = manilaToday(new Date(now - DAY_MS));
  tomorrow = manilaToday(new Date(now + DAY_MS));
  await resetFeatureTables();
  await resetAuthTables();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-FT-020〜022・038: API-031 POST /api/spots", () => {
  it("UT-FT-020: 登録すると spot・spot_change（created）・今日の回数が 1 つの batch で保存される", async () => {
    const { cookie, userId } = await loginMember();
    const before = Date.now();

    const response = await postSpot(cookie, {
      name: " 桟橋 ",
      lat: 10.31571234,
      lng: 123.88540009,
    });

    expect(response.status).toBe(201);
    const body = await response.json<{ status: string; id: string }>();
    expect(body.status).toBe("ok");
    expect(Object.keys(body).sort()).toEqual(["id", "status"]);
    const row = await requireSpotRow(body.id);
    expect(row).toMatchObject({
      name: "桟橋",
      lat: 10.315712,
      lng: 123.8854,
      fee_status: "unknown",
      fee_note: null,
      fee_source: null,
      fee_source_note: null,
      fee_source_url: null,
      fee_checked_on: null,
      fee_updated_by: null,
      fishing_status: "unknown",
      fishing_note: null,
      fishing_source: null,
      fishing_checked_on: null,
      fishing_updated_by: null,
      created_by: userId,
      hidden_at: null,
    });
    expect(row.created_at).toBeGreaterThanOrEqual(before);
    expect(row.updated_at).toBe(row.created_at);
    const changes = await changeRows(body.id);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      field: "created",
      old_value: null,
      new_value: "桟橋",
      note: null,
      changed_by: userId,
      changed_at: row.created_at,
    });
    expect(await rateLimitCount(userId, today)).toBe(1);
  });

  const invalidBodies: [string, unknown][] = [
    ["名前が空", { name: "", lat: 10, lng: 123 }],
    ["名前が空白だけ", { name: " \u3000 ", lat: 10, lng: 123 }],
    ["名前が 51 文字", { name: "あ".repeat(51), lat: 10, lng: 123 }],
    ["名前が 151 バイト（38 文字）", { name: `${"😀".repeat(37)}あ`, lat: 10, lng: 123 }],
    ["名前に改行", { name: "桟\n橋", lat: 10, lng: 123 }],
    ["名前に向きを変える記号", { name: "桟\u202E橋", lat: 10, lng: 123 }],
    ["lat が 90.0000001", { name: "桟橋", lat: 90.0000001, lng: 123 }],
    ["lat が -90.0000001", { name: "桟橋", lat: -90.0000001, lng: 123 }],
    ['lat が文字の "10.3"', { name: "桟橋", lat: "10.3", lng: 123 }],
    ["lat が null", { name: "桟橋", lat: null, lng: 123 }],
    ["lat がない", { name: "桟橋", lng: 123 }],
    ["lng が 180.0000001", { name: "桟橋", lat: 10, lng: 180.0000001 }],
    ["本文が配列", "[1,2]"],
    ["本文が読めない JSON", "{name:"],
  ];

  it.each(invalidBodies)(
    "UT-FT-021: %s は 400 invalid_input。行が増えない",
    async (_label, body) => {
      const { cookie } = await loginMember();
      const before = await featureRowsSnapshot();

      const response = await postSpot(cookie, body);

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    },
  );

  it.each([
    ["名前 50 文字・150 バイト", { name: "あ".repeat(50), lat: 10, lng: 123 }, 10, 123],
    ["lat 90・lng 180", { name: "北東", lat: 90, lng: 180 }, 90, 180],
    ["lat -90・lng -180", { name: "南西", lat: -90, lng: -180 }, -90, -180],
    ["lat -0.0000001 は 0（-0 でない）", { name: "赤道", lat: -0.0000001, lng: 0 }, 0, 0],
  ])("UT-FT-022: %s は 201", async (_label, body, lat, lng) => {
    const { cookie } = await loginMember();

    const response = await postSpot(cookie, body);

    expect(response.status).toBe(201);
    const { id } = await response.json<{ id: string }>();
    const row = await requireSpotRow(id);
    expect(row.name).toBe(body.name);
    expect(Object.is(row.lat, lat)).toBe(true);
    expect(Object.is(row.lng, lng)).toBe(true);
  });

  it("UT-FT-038: 今日 249 の人の登録は 201 で 250、もう一度は 429 で何も増えない", async () => {
    const { cookie, userId } = await loginMember();
    await setRateLimit(userId, today, 249);

    const first = await postSpot(cookie, { name: "一つ目", lat: 10, lng: 123 });

    expect(first.status).toBe(201);
    expect(await rateLimitCount(userId, today)).toBe(250);
    const before = await featureRowsSnapshot();

    const second = await postSpot(cookie, { name: "二つ目", lat: 10, lng: 123 });

    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({ status: "error", code: "rate_limited" });
    expect(await featureRowsSnapshot()).toEqual(before);
    expect(await countFeatureRows("spot")).toBe(1);
    expect(await countFeatureRows("spot_change")).toBe(1);
  });

  it("UT-FT-038: 今日の行がない人の登録は 201 で、今日の行が count = 1 でできる（昨日の 250 は数えない）", async () => {
    const { cookie, userId } = await loginMember();
    await setRateLimit(userId, yesterday, 250);

    const response = await postSpot(cookie, { name: "桟橋", lat: 10, lng: 123 });

    expect(response.status).toBe(201);
    expect(await rateLimitCount(userId, today)).toBe(1);
    expect(await rateLimitCount(userId, yesterday)).toBe(250);
  });
});

describe("UT-FT-023: API-030 GET /api/spots", () => {
  it("メンバーは表示中の 2 件、運営者は非表示の 1 件も。項目は地図に要るものだけ", async () => {
    const member = await loginMember();
    const admin = await loginAdmin();
    const a = await insertSpot({ name: "A", lat: 10.1, lng: 123.1, createdBy: member.userId });
    const b = await insertSpot({
      name: "B",
      lat: 10.2,
      lng: 123.2,
      fishingStatus: "banned",
      fishingSource: "sign",
      fishingCheckedOn: today,
      feeStatus: "paid",
    });
    const hidden = await insertSpot({
      name: "C",
      lat: 10.3,
      lng: 123.3,
      hiddenAt: new Date(),
      hiddenBy: admin.userId,
    });

    const memberResponse = await get(member.cookie, "/api/spots");
    const adminResponse = await get(admin.cookie, "/api/spots");

    expect(memberResponse.status).toBe(200);
    const memberBody = await memberResponse.json<SpotListResponse>();
    const byName = (x: { name: string }, y: { name: string }) => x.name.localeCompare(y.name);
    expect(memberBody.spots.sort(byName)).toEqual([
      { id: a, name: "A", lat: 10.1, lng: 123.1, fishingStatus: "unknown", hidden: false },
      { id: b, name: "B", lat: 10.2, lng: 123.2, fishingStatus: "banned", hidden: false },
    ]);
    const adminBody = await adminResponse.json<SpotListResponse>();
    expect(adminBody.spots.sort(byName)).toEqual([
      { id: a, name: "A", lat: 10.1, lng: 123.1, fishingStatus: "unknown", hidden: false },
      { id: b, name: "B", lat: 10.2, lng: 123.2, fishingStatus: "banned", hidden: false },
      { id: hidden, name: "C", lat: 10.3, lng: 123.3, fishingStatus: "unknown", hidden: true },
    ]);
  });

  it("釣り場がなければ空の一覧", async () => {
    const { cookie } = await loginMember();
    const response = await get(cookie, "/api/spots");
    expect(await response.json()).toEqual({ status: "ok", spots: [] });
  });
});

describe("UT-FT-024・025: API-032 GET /api/spots/:id", () => {
  it("UT-FT-024: 料金を入力した釣り場は、§4.4 の形で、入力したメンバーは表示名", async () => {
    const { cookie, userId } = await loginMember();
    const other = await insertUser(OTHER, "花子");
    const created = new Date(1767000000000);
    const updated = new Date(1767000000123);
    const id = await insertSpot({
      name: "Moalboal の桟橋",
      lat: 9.9426,
      lng: 123.3962,
      createdBy: other,
      createdAt: created,
      updatedAt: updated,
      feeStatus: "paid",
      feeNote: "1 人 100 PHP",
      feeSource: "sns",
      feeSourceNote: "Facebook",
      feeSourceUrl: "https://www.facebook.com/groups/x",
      feeCheckedOn: "2026-12-20",
      feeUpdatedBy: userId,
    });

    const response = await get(cookie, `/api/spots/${id}`);

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      status: "ok",
      spot: {
        id,
        name: "Moalboal の桟橋",
        lat: 9.9426,
        lng: 123.3962,
        createdByName: "花子",
        createdAt: 1767000000000,
        version: 1767000000123,
        hidden: false,
        fee: {
          status: "paid",
          note: "1 人 100 PHP",
          source: "sns",
          sourceNote: "Facebook",
          sourceUrl: "https://www.facebook.com/groups/x",
          checkedOn: "2026-12-20",
          updatedByName: "太郎",
        },
        fishing: {
          status: "unknown",
          note: null,
          source: null,
          sourceNote: null,
          sourceUrl: null,
          checkedOn: null,
          updatedByName: null,
        },
      },
    } satisfies SpotDetailResponse);
    // メールアドレスと利用者の ID は、応答のどこにもない（§2.5）
    expect(text).not.toContain("@example.com");
    expect(text).not.toContain(userId);
    expect(text).not.toContain(other);
  });

  it("UT-FT-024: 登録したままの釣り場は、2 組とも値が空。登録したメンバーが退会していれば createdByName は null", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot({ createdBy: null });

    const body = await (await get(cookie, `/api/spots/${id}`)).json<SpotDetailResponse>();

    expect(body.spot.createdByName).toBeNull();
    expect(body.spot.fee).toEqual({ ...UNKNOWN_INFO, updatedByName: null });
    expect(body.spot.fishing).toEqual({ ...UNKNOWN_INFO, updatedByName: null });
  });

  it.each([
    ["ない ID", MISSING_ID],
    ["UUID の形でない ID", "abc"],
    ["大文字の UUID", MISSING_ID.toUpperCase()],
  ])("UT-FT-025: %s は 404 not_found", async (_label, id) => {
    const { cookie } = await loginMember();
    const response = await get(cookie, `/api/spots/${id}`);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });

  it("UT-FT-025: 非表示の釣り場は、メンバーには 404、運営者には 200（hidden: true）", async () => {
    const member = await loginMember();
    const admin = await loginAdmin();
    const id = await insertSpot({ hiddenAt: new Date(), hiddenBy: admin.userId });

    const memberResponse = await get(member.cookie, `/api/spots/${id}`);
    const adminResponse = await get(admin.cookie, `/api/spots/${id}`);

    expect(memberResponse.status).toBe(404);
    expect(await memberResponse.json()).toEqual({ status: "error", code: "not_found" });
    expect(adminResponse.status).toBe(200);
    const body = await adminResponse.json<SpotDetailResponse>();
    expect(body.spot.id).toBe(id);
    expect(body.spot.hidden).toBe(true);
  });
});

describe("UT-FT-026〜033: API-033 PATCH /api/spots/:id", () => {
  it("UT-FT-026: 料金を有料にすると 4 行の履歴、fee_updated_by は自分、回数が 4 増える", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    const version = await versionOf(id);
    await setRateLimit(userId, today, 10);
    const before = Date.now();

    const response = await patchSpot(
      cookie,
      id,
      updateBody(
        version,
        {
          status: "paid",
          note: "1 人 100 PHP",
          source: "sign",
          sourceNote: null,
          sourceUrl: null,
          checkedOn: today,
        },
        UNKNOWN_INFO,
        "看板で確認",
      ),
    );

    expect(response.status).toBe(200);
    const body = await response.json<UpdateSpotResponse>();
    expect(body.status).toBe("ok");
    expect(body.changed).toBe(4);
    expect(body.version).toBeGreaterThan(version);
    expect(body.version).toBeGreaterThanOrEqual(before);
    const row = await requireSpotRow(id);
    expect(row).toMatchObject({
      fee_status: "paid",
      fee_note: "1 人 100 PHP",
      fee_source: "sign",
      fee_source_note: null,
      fee_source_url: null,
      fee_checked_on: today,
      fee_updated_by: userId,
      fishing_status: "unknown",
      fishing_updated_by: null,
      updated_at: body.version,
    });
    const changes = await changeRows(id);
    expect(changes.map(({ field, old_value, new_value }) => [field, old_value, new_value])).toEqual(
      [
        ["fee_status", "unknown", "paid"],
        ["fee_note", null, "1 人 100 PHP"],
        ["fee_source", null, "sign"],
        ["fee_checked_on", null, today],
      ],
    );
    for (const change of changes) {
      expect(change).toMatchObject({
        note: "看板で確認",
        changed_by: userId,
        changed_at: body.version,
      });
    }
    expect(await rateLimitCount(userId, today)).toBe(14);
  });

  it("UT-FT-026: 釣りの可否だけを変えると fishing_updated_by だけが自分になる", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();

    const response = await patchSpot(
      cookie,
      id,
      updateBody(await versionOf(id), UNKNOWN_INFO, {
        status: "allowed",
        note: null,
        source: "government",
        sourceNote: null,
        sourceUrl: null,
        checkedOn: today,
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json<UpdateSpotResponse>()).toMatchObject({ changed: 3 });
    const row = await requireSpotRow(id);
    expect(row.fee_updated_by).toBeNull();
    expect(row.fishing_updated_by).toBe(userId);
  });

  it.each([
    ["大文字の URL", "HTTPS://WWW.FACEBOOK.COM/groups/x", "https://www.facebook.com/groups/x"],
    // 要確認 C-F13: workerd の URL も、全角の英字のドメインを facebook.com にする（画面の UT-FT-102 と同じ）
    [
      "全角の英字のドメイン",
      "https://ｆａｃｅｂｏｏｋ.com/groups/x",
      "https://facebook.com/groups/x",
    ],
  ])("UT-FT-027: %s は正規化した形で保存され、API-032 でも同じ", async (_label, url, saved) => {
    const { cookie } = await loginMember();
    const id = await insertSpot();

    const response = await patchSpot(
      cookie,
      id,
      updateBody(await versionOf(id), UNKNOWN_INFO, {
        status: "banned",
        note: "海洋保護区",
        source: "sns",
        sourceNote: null,
        sourceUrl: url,
        checkedOn: today,
      }),
    );

    expect(response.status).toBe(200);
    expect((await requireSpotRow(id)).fishing_source_url).toBe(saved);
    const detail = await (await get(cookie, `/api/spots/${id}`)).json<SpotDetailResponse>();
    expect(detail.spot.fishing.sourceUrl).toBe(saved);
    const urlChange = (await changeRows(id)).find((row) => row.field === "fishing_source_url");
    expect(urlChange?.new_value).toBe(saved);
  });

  const paid = { status: "paid", note: null, source: "sign", sourceNote: null, sourceUrl: null };
  // checkedOn の today は、テストの中で build を呼ぶときに読む
  const sns = () => ({ ...paid, source: "sns", checkedOn: today });
  const invalid: [string, (version: number) => unknown][] = [
    ["paid で情報源なし", (v) => updateBody(v, { ...paid, source: null, checkedOn: today })],
    ["paid で確認日なし", (v) => updateBody(v, { ...paid, checkedOn: null })],
    ["sns で URL なし", (v) => updateBody(v, sns())],
    ["URL が http://", (v) => updateBody(v, { ...sns(), sourceUrl: "http://facebook.com/x" })],
    ["URL が javascript:", (v) => updateBody(v, { ...sns(), sourceUrl: "javascript:alert(1)" })],
    [
      "URL が evil-facebook.com",
      (v) => updateBody(v, { ...sns(), sourceUrl: "https://evil-facebook.com/x" }),
    ],
    [
      "URL が facebook.com.（末尾に点）",
      (v) => updateBody(v, { ...sns(), sourceUrl: "https://facebook.com./x" }),
    ],
    [
      "URL にユーザー名",
      (v) => updateBody(v, { ...sns(), sourceUrl: "https://name@facebook.com/x" }),
    ],
    ["URL にポート", (v) => updateBody(v, { ...sns(), sourceUrl: "https://facebook.com:8443/x" })],
    [
      "URL が正規化で 501 バイト",
      (v) => updateBody(v, { ...sns(), sourceUrl: `https://facebook.com/${"a".repeat(480)}` }),
    ],
    [
      "sign で URL あり",
      (v) => updateBody(v, { ...paid, checkedOn: today, sourceUrl: "https://facebook.com/x" }),
    ],
    ["unknown で情報源あり", (v) => updateBody(v, { ...UNKNOWN_INFO, source: "sign" })],
    [
      "free でメモあり",
      (v) => updateBody(v, { ...paid, status: "free", note: "x", checkedOn: today }),
    ],
    [
      "allowed で内容あり",
      (v) =>
        updateBody(v, UNKNOWN_INFO, {
          ...paid,
          status: "allowed",
          note: "x",
          checkedOn: today,
        }),
    ],
    ["確認日が明日（フィリピン時間）", (v) => updateBody(v, { ...paid, checkedOn: tomorrow })],
    ["確認日が 2026-02-30", (v) => updateBody(v, { ...paid, checkedOn: "2026-02-30" })],
    ["確認日が 2026-1-1", (v) => updateBody(v, { ...paid, checkedOn: "2026-1-1" })],
    ["備考 101 文字", (v) => updateBody(v, UNKNOWN_INFO, UNKNOWN_INFO, "あ".repeat(101))],
    ["version が文字", (v) => ({ ...updateBody(v), version: String(v) })],
    // 値を変える本文で送る（変わる項目が 0 だと、規則がなくても 200 changed: 0 になり、batch まで進まない）
    [
      "version が Number.MAX_SAFE_INTEGER（new Date が不正になる値）",
      () => updateBody(Number.MAX_SAFE_INTEGER, fiveFeeFields()),
    ],
    [
      "version が 8.64e15（version + 1 が Date の範囲の外）",
      () => updateBody(8.64e15, fiveFeeFields()),
    ],
    ["fee がない", (v) => ({ version: v, fishing: UNKNOWN_INFO, note: null })],
    ["本文が配列", () => "[1]"],
    ["本文が読めない JSON", () => "{"],
  ];

  it.each(invalid)(
    "UT-FT-028: %s は 400 invalid_input。updated_at と履歴が変わらない",
    async (_label, build) => {
      const { cookie } = await loginMember();
      const id = await insertSpot();
      const before = await featureRowsSnapshot();

      const response = await patchSpot(cookie, id, build(await versionOf(id)));

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    },
  );

  it("UT-FT-029: version が上限（8.64e15 − 1）は規則を通り、今の version と違うので 409 conflict。何も変わらない", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const before = await featureRowsSnapshot();

    const response = await patchSpot(cookie, id, updateBody(MAX_SPOT_VERSION, fiveFeeFields()));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "error", code: "conflict" });
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("UT-FT-029: URL ちょうど 500 バイト・確認日が今日・メモ 100 文字・内容 200 文字（改行入り）・補足 50 文字は 200", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const url = `https://facebook.com/${"a".repeat(479)}`;
    expect(new TextEncoder().encode(url).length).toBe(500);
    const content = `${"あ".repeat(99)}\n${"あ".repeat(100)}`;

    const response = await patchSpot(
      cookie,
      id,
      updateBody(
        await versionOf(id),
        {
          status: "paid",
          note: "メ".repeat(100),
          source: "sns",
          sourceNote: "補".repeat(50),
          sourceUrl: url,
          checkedOn: today,
        },
        {
          status: "conditional",
          note: content,
          source: "sign",
          sourceNote: null,
          sourceUrl: null,
          checkedOn: today,
        },
      ),
    );

    expect(response.status).toBe(200);
    const row = await requireSpotRow(id);
    expect(row.fee_source_url).toBe(url);
    expect(row.fee_note).toBe("メ".repeat(100));
    expect(row.fee_source_note).toBe("補".repeat(50));
    expect(row.fishing_note).toBe(content);
  });

  it("UT-FT-030: 今と同じ値を送ると 200 changed: 0、version は今のまま。何も書かない", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot({
      feeStatus: "free",
      feeSource: "sign",
      feeCheckedOn: "2026-12-01",
    });
    const version = await versionOf(id);
    const before = await featureRowsSnapshot();

    const response = await patchSpot(
      cookie,
      id,
      updateBody(
        version,
        {
          status: "free",
          note: null,
          source: "sign",
          sourceNote: " ",
          sourceUrl: null,
          checkedOn: "2026-12-01",
        },
        UNKNOWN_INFO,
        "備考だけ",
      ),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", changed: 0, version });
    expect(await featureRowsSnapshot()).toEqual(before);
    expect(await rateLimitCount(userId, today)).toBeNull();
  });

  it("UT-FT-031: 料金を 2 回変えると、fee_status の履歴が 2 行で、API-034 で 2 行とも見える", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const free = {
      status: "free",
      note: null,
      source: "sign",
      sourceNote: null,
      sourceUrl: null,
      checkedOn: today,
    };

    const first = await patchSpot(cookie, id, updateBody(await versionOf(id), free));
    expect(first.status).toBe(200);
    const second = await patchSpot(
      cookie,
      id,
      updateBody((await first.json<UpdateSpotResponse>()).version, { ...free, status: "paid" }),
    );
    expect(second.status).toBe(200);
    expect(await second.json<UpdateSpotResponse>()).toMatchObject({ changed: 1 });

    const statusRows = (await changeRows(id)).filter((row) => row.field === "fee_status");
    expect(statusRows.map((row) => [row.old_value, row.new_value])).toEqual([
      ["unknown", "free"],
      ["free", "paid"],
    ]);
    const history = await (
      await get(cookie, `/api/spots/${id}/changes`)
    ).json<SpotChangesResponse>();
    expect(
      history.changes
        .filter((change) => change.field === "fee_status")
        .map((change) => [change.oldValue, change.newValue]),
    ).toEqual([
      ["free", "paid"],
      ["unknown", "free"],
    ]);
  });

  it("UT-FT-032 ①: 古い version は 409 conflict。履歴・値・回数が変わらない", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    const stale = await versionOf(id);
    const ok = await patchSpot(cookie, id, updateBody(stale, fiveFeeFields()));
    expect(ok.status).toBe(200);
    const before = await featureRowsSnapshot();

    const response = await patchSpot(cookie, id, updateBody(stale, UNKNOWN_INFO));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "error", code: "conflict" });
    expect(await featureRowsSnapshot()).toEqual(before);
    expect(await rateLimitCount(userId, today)).toBe(5);
  });

  it("UT-FT-032 ②: API の SELECT のあと、batch の直前に非表示にされると 409（何も書かれない）", async () => {
    const { cookie } = await loginMember();
    const admin = await insertUser(ADMIN, "運営");
    const id = await insertSpot();
    const hiddenAt = Date.now();
    const hookEnv: Env = {
      ...env,
      DB: beforeBatchDb(env.DB, async () => {
        await env.DB.prepare("UPDATE spot SET hidden_at = ?, hidden_by = ? WHERE id = ?")
          .bind(hiddenAt, admin, id)
          .run();
      }),
    };
    const version = await versionOf(id);

    const response = await patchSpot(cookie, id, updateBody(version, fiveFeeFields()), hookEnv);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "error", code: "conflict" });
    const row = await requireSpotRow(id);
    expect(row).toMatchObject({ fee_status: "unknown", updated_at: version, hidden_at: hiddenAt });
    expect(await changeRows(id)).toEqual([]);
    expect(await countFeatureRows("rate_limit")).toBe(0);
  });

  it("UT-FT-032 ③④: 要求の前に非表示にされた釣り場・ない ID・UUID の形でない ID は 404", async () => {
    const { cookie } = await loginMember();
    const admin = await insertUser(ADMIN, "運営");
    const id = await insertSpot();
    const version = await versionOf(id);
    await env.DB.prepare("UPDATE spot SET hidden_at = ?, hidden_by = ? WHERE id = ?")
      .bind(Date.now(), admin, id)
      .run();
    const before = await featureRowsSnapshot();

    for (const target of [id, MISSING_ID, "abc"]) {
      const response = await patchSpot(cookie, target, updateBody(version, fiveFeeFields()));
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "error", code: "not_found" });
    }
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("UT-FT-032: 運営者は非表示の釣り場も更新できる（hidden_at はそのまま）", async () => {
    const admin = await loginAdmin();
    const hiddenAt = Date.now();
    const id = await insertSpot({ hiddenAt: new Date(hiddenAt), hiddenBy: admin.userId });

    const response = await patchSpot(
      admin.cookie,
      id,
      updateBody(await versionOf(id), fiveFeeFields()),
    );

    expect(response.status).toBe(200);
    expect(await requireSpotRow(id)).toMatchObject({
      fee_status: "paid",
      fee_updated_by: admin.userId,
      hidden_at: hiddenAt,
    });
    expect(await changeRows(id)).toHaveLength(5);
  });

  it("UT-FT-033: 料金を unknown に戻すと 5 つの列が空になり、値のあった項目の数だけ履歴の行", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot({
      feeStatus: "paid",
      feeNote: "100 PHP",
      feeSource: "sign",
      feeCheckedOn: "2026-12-01",
      feeUpdatedBy: null,
    });

    const response = await patchSpot(cookie, id, updateBody(await versionOf(id), UNKNOWN_INFO));

    expect(response.status).toBe(200);
    expect(await response.json<UpdateSpotResponse>()).toMatchObject({ changed: 4 });
    expect(await requireSpotRow(id)).toMatchObject({
      fee_status: "unknown",
      fee_note: null,
      fee_source: null,
      fee_source_note: null,
      fee_source_url: null,
      fee_checked_on: null,
      fee_updated_by: userId,
    });
    expect(
      (await changeRows(id)).map(({ field, old_value, new_value }) => [
        field,
        old_value,
        new_value,
      ]),
    ).toEqual([
      ["fee_status", "paid", "unknown"],
      ["fee_note", "100 PHP", null],
      ["fee_source", "sign", null],
      ["fee_checked_on", "2026-12-01", null],
    ]);
  });
});

describe("UT-FT-034・035: API-034 GET /api/spots/:id/changes", () => {
  // 履歴 51 行（created 1 + 更新 50）。同じ changed_at の行を 3 組入れる（同じ時刻は id の大きい順）
  async function seedChanges(spotId: string, changedBy: string | null): Promise<string[]> {
    const base = 1767000000000;
    const rows = Array.from({ length: 51 }, (_, i) => ({
      id: crypto.randomUUID(),
      spotId,
      field: i === 0 ? ("created" as const) : (SPOT_CHANGE_FIELDS[i % 12] ?? "fee_status"),
      oldValue: i === 0 ? null : `old${i}`,
      newValue: i === 0 ? "桟橋" : `new${i}`,
      note: i === 0 ? null : "備考",
      changedBy,
      // 10〜12・20〜21・49〜50 は同じ時刻
      changedAt: new Date(
        base + (i >= 10 && i <= 12 ? 10 : i >= 20 && i <= 21 ? 20 : i >= 49 ? 49 : i) * 1000,
      ),
    }));
    for (const row of rows) {
      await drizzle(env.DB).insert(spotChange).values(row);
    }
    // 期待する並び: changed_at の大きい順、同じ時刻は id の大きい順
    return [...rows]
      .sort(
        (x, y) =>
          y.changedAt.getTime() - x.changedAt.getTime() || (y.id > x.id ? 1 : y.id < x.id ? -1 : 0),
      )
      .map((row) => row.id);
  }

  it("UT-FT-034: 1 ページ目は新しい順に 50 行と nextCursor、2 ページ目は created の 1 行と null", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    const expected = await seedChanges(id, userId);

    const first = await get(cookie, `/api/spots/${id}/changes`);

    expect(first.status).toBe(200);
    const page1 = await first.json<SpotChangesResponse>();
    expect(page1.changes.map((change) => change.id)).toEqual(expected.slice(0, 50));
    const last = page1.changes[49];
    expect(page1.nextCursor).toBe(encodeCursor(last?.changedAt ?? 0, last?.id ?? ""));
    // いちばん新しい時刻（49・50 の 2 行）のうち、id の大きい方が先頭。中身は入れた行と同じ
    const head = page1.changes[0];
    const index = head?.newValue === "new49" ? 49 : 50;
    expect(head).toEqual({
      id: expected[0],
      field: SPOT_CHANGE_FIELDS[index % 12],
      oldValue: `old${String(index)}`,
      newValue: `new${String(index)}`,
      note: "備考",
      changedByName: "太郎",
      changedAt: 1767000049000,
    });
    expect(Object.keys(page1.changes[0] ?? {}).sort()).toEqual([
      "changedAt",
      "changedByName",
      "field",
      "id",
      "newValue",
      "note",
      "oldValue",
    ]);

    const second = await get(
      cookie,
      `/api/spots/${id}/changes?cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
    );

    expect(second.status).toBe(200);
    const page2 = await second.json<SpotChangesResponse>();
    expect(page2.changes.map((change) => change.id)).toEqual(expected.slice(50));
    expect(page2.changes[0]).toMatchObject({ field: "created", oldValue: null, newValue: "桟橋" });
    expect(page2.nextCursor).toBeNull();
  });

  it("UT-FT-034: 履歴がちょうど 50 行なら nextCursor は null。退会したメンバーの行は changedByName が null", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const expected = await seedChanges(id, null);
    await env.DB.prepare("DELETE FROM spot_change WHERE id = ?").bind(expected[50]).run();

    const page = await (await get(cookie, `/api/spots/${id}/changes`)).json<SpotChangesResponse>();

    expect(page.changes).toHaveLength(50);
    expect(page.nextCursor).toBeNull();
    expect(page.changes.every((change) => change.changedByName === null)).toBe(true);
  });

  it("UT-FT-034: ほかの釣り場の履歴は入らない", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const other = await insertSpot();
    await seedChanges(other, null);

    const page = await (await get(cookie, `/api/spots/${id}/changes`)).json<SpotChangesResponse>();

    expect(page).toEqual({ status: "ok", changes: [], nextCursor: null });
  });

  it.each([
    ["cursor=abc", "?cursor=abc"],
    ["cursor が空", "?cursor="],
    ["cursor の後半が UUID でない", "?cursor=1_x"],
  ])("UT-FT-035: %s は 400 invalid_input", async (_label, query) => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const response = await get(cookie, `/api/spots/${id}/changes${query}`);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
  });

  it("UT-FT-035: ない釣り場・UUID の形でない ID・メンバーが非表示の釣り場は 404。運営者は非表示でも 200", async () => {
    const member = await loginMember();
    const admin = await loginAdmin();
    const hidden = await insertSpot({ hiddenAt: new Date(), hiddenBy: admin.userId });
    await seedChanges(hidden, admin.userId);

    for (const target of [MISSING_ID, "abc", hidden]) {
      const response = await get(member.cookie, `/api/spots/${target}/changes`);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "error", code: "not_found" });
    }
    const response = await get(admin.cookie, `/api/spots/${hidden}/changes`);
    expect(response.status).toBe(200);
    expect((await response.json<SpotChangesResponse>()).changes).toHaveLength(50);
  });
});

describe("UT-FT-007: 変更履歴の一覧の問い合わせの計画（C-F06）", () => {
  it.each([
    ["1 ページ目", null],
    ["続き（行の値の比べ方）", { at: 1767000000000, id: MISSING_ID }],
  ])(
    "%s は spot_change_spot_changed_idx を使い、並べ替えに一時の B-tree を使わない",
    async (_label, cursor) => {
      const query = spotChangesQuery(drizzle(env.DB), MISSING_ID, cursor).toSQL();
      const { results } = await env.DB.prepare(`EXPLAIN QUERY PLAN ${query.sql}`)
        .bind(...query.params)
        .all<{ detail: string }>();
      const plan = results.map((row) => row.detail).join("\n");

      expect(plan).toContain("spot_change_spot_changed_idx");
      expect(plan).not.toContain("USE TEMP B-TREE");
    },
  );
});

describe("UT-FT-036: batch が D1 の中で失敗すると、全部が戻る（C-F05）", () => {
  it("① API-031 で spot_change の INSERT（2 つ目）が失敗すると 500。spot も回数も増えない", async () => {
    const { cookie, userId } = await loginMember();
    await setRateLimit(userId, today, 3);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const before = await featureRowsSnapshot();

    const response = await withAbortTrigger("spot_change", "INSERT", () =>
      postSpot(cookie, { name: "桟橋", lat: 10, lng: 123 }),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ status: "error", code: "internal" });
    expect(consoleError.mock.calls).toEqual([["unexpected error"]]);
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("② API-033 で spot の UPDATE（履歴の INSERT のあと）が失敗すると 500。履歴・値・回数が変わらない", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    await setRateLimit(userId, today, 3);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const version = await versionOf(id);
    const before = await featureRowsSnapshot();

    const response = await withAbortTrigger("spot", "UPDATE", () =>
      patchSpot(cookie, id, updateBody(version, fiveFeeFields())),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ status: "error", code: "internal" });
    expect(consoleError.mock.calls).toEqual([["unexpected error"]]);
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("③ API-033 で最後の rate_limit の INSERT（今日の行がない）が失敗すると 500。履歴も値も戻る", async () => {
    const { cookie } = await loginMember();
    const id = await insertSpot();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const version = await versionOf(id);
    const before = await featureRowsSnapshot();

    const response = await withAbortTrigger("rate_limit", "INSERT", () =>
      patchSpot(cookie, id, updateBody(version, fiveFeeFields())),
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ status: "error", code: "internal" });
    expect(consoleError.mock.calls).toEqual([["unexpected error"]]);
    expect(await featureRowsSnapshot()).toEqual(before);
  });
});

describe("UT-FT-037: API-033 の変更履歴の行数の上限（U-12）", () => {
  it("今日 238 の人の 12 項目の保存は 200 で 250（ちょうどは通る）。続く 1 項目は 429 で何も変わらない", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    await setRateLimit(userId, today, 238);

    const first = await patchTwelve(cookie, id);

    expect(first.status).toBe(200);
    expect(await first.json<UpdateSpotResponse>()).toMatchObject({ changed: 12 });
    expect(await rateLimitCount(userId, today)).toBe(250);
    const before = await featureRowsSnapshot();
    const { fee, fishing } = twelveFields(id.slice(0, 8));

    const second = await patchSpot(
      cookie,
      id,
      updateBody(await versionOf(id), { ...fee, note: "変更" }, fishing),
    );

    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({ status: "error", code: "rate_limited" });
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("昨日の行だけが 250 の人は、今日の行ができて 200", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    await setRateLimit(userId, yesterday, 250);

    const response = await patchTwelve(cookie, id);

    expect(response.status).toBe(200);
    expect(await rateLimitCount(userId, today)).toBe(12);
    expect(await rateLimitCount(userId, yesterday)).toBe(250);
  });

  it("今日 250 の人が今と同じ値を送ると 200 changed: 0 で、count は 250 のまま", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    await setRateLimit(userId, today, 250);

    const response = await patchSpot(cookie, id, updateBody(await versionOf(id)));

    expect(response.status).toBe(200);
    expect(await response.json<UpdateSpotResponse>()).toMatchObject({ changed: 0 });
    expect(await rateLimitCount(userId, today)).toBe(250);
  });

  it("今日 245 の人の、1 項目の古い version は 409、規則に合わない値は 400。どちらも 245 のまま", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot({
      feeStatus: "free",
      feeSource: "sign",
      feeCheckedOn: "2026-12-01",
    });
    const version = await versionOf(id);
    await env.DB.prepare("UPDATE spot SET updated_at = ? WHERE id = ?")
      .bind(version + 5, id)
      .run();
    await setRateLimit(userId, today, 245);
    // 確認日の 1 項目だけを変える（245 + 1 = 246 は上限の内側）
    const free = {
      status: "free",
      note: null,
      source: "sign",
      sourceNote: null,
      sourceUrl: null,
      checkedOn: today,
    };
    const before = await featureRowsSnapshot();

    const stale = await patchSpot(cookie, id, updateBody(version, free));
    const invalidBody = await patchSpot(
      cookie,
      id,
      updateBody(version + 5, { ...free, source: null }),
    );

    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ status: "error", code: "conflict" });
    expect(invalidBody.status).toBe(400);
    expect(await invalidBody.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await rateLimitCount(userId, today)).toBe(245);
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("今日 245 の人の、12 項目の古い version（上限と version の両方に当たる）は 429。何も保存されない", async () => {
    const { cookie, userId } = await loginMember();
    const id = await insertSpot();
    const version = await versionOf(id);
    await env.DB.prepare("UPDATE spot SET updated_at = ? WHERE id = ?")
      .bind(version + 5, id)
      .run();
    await setRateLimit(userId, today, 245);
    const before = await featureRowsSnapshot();

    const response = await patchTwelve(cookie, id, version);

    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ status: "error", code: "rate_limited" });
    expect(await featureRowsSnapshot()).toEqual(before);
  });

  it("ほかの人の今日の行が 250 でも、自分には効かない", async () => {
    const { cookie, userId } = await loginMember();
    const other = await insertUser(OTHER, "花子");
    await setRateLimit(other, today, 250);
    const id = await insertSpot();

    const response = await patchTwelve(cookie, id);

    expect(response.status).toBe(200);
    expect(await rateLimitCount(userId, today)).toBe(12);
    expect(await rateLimitCount(other, today)).toBe(250);
  });
});

describe("UT-FT-019: 同時の保存でも上限を超えない（U-12・C-F05）", () => {
  it("① 要求 1 の batch の直前に、同じ人の要求 2（5 項目）が確定すると、要求 1（12 項目）は 429", async () => {
    const { cookie, userId } = await loginMember();
    const spotA = await insertSpot({ name: "A" });
    const spotB = await insertSpot({ name: "B" });
    await setRateLimit(userId, today, 238);
    const versionA = await versionOf(spotA);
    const versionB = await versionOf(spotB);
    let second: Response | undefined;
    // 要求 2 は本物の D1（env）で送る
    const hookEnv: Env = {
      ...env,
      DB: beforeBatchDb(env.DB, async () => {
        second = await patchSpot(cookie, spotB, updateBody(versionB, fiveFeeFields()));
      }),
    };

    const first = await patchTwelve(cookie, spotA, versionA, hookEnv);

    expect(second?.status).toBe(200);
    expect(await rateLimitCount(userId, today)).toBe(243);
    expect(first.status).toBe(429);
    expect(await first.json()).toEqual({ status: "error", code: "rate_limited" });
    expect(await requireSpotRow(spotA)).toMatchObject({
      fee_status: "unknown",
      fishing_status: "unknown",
      updated_at: versionA,
    });
    expect(await changeRows(spotA)).toEqual([]);
    expect(await changeRows(spotB)).toHaveLength(5);
  });

  it("② 今日 249 の人の登録の batch の直前に、同じ人の登録が確定すると、あとの方は 429", async () => {
    const { cookie, userId } = await loginMember();
    await setRateLimit(userId, today, 249);
    let second: Response | undefined;
    const hookEnv: Env = {
      ...env,
      DB: beforeBatchDb(env.DB, async () => {
        second = await postSpot(cookie, { name: "二つ目", lat: 10, lng: 123 });
      }),
    };

    const first = await postSpot(cookie, { name: "一つ目", lat: 10, lng: 123 }, hookEnv);

    expect(second?.status).toBe(201);
    expect(first.status).toBe(429);
    expect(await rateLimitCount(userId, today)).toBe(250);
    expect(await countFeatureRows("spot")).toBe(1);
    expect(await countFeatureRows("spot_change")).toBe(1);
  });

  it("③ 今日 230 の人の 12 項目の保存 3 本を同時に送ると、200 は 1 本だけで、ほかは 429", async () => {
    const { cookie, userId } = await loginMember();
    const ids = [await insertSpot(), await insertSpot(), await insertSpot()];
    await setRateLimit(userId, today, 230);
    const versions = await Promise.all(ids.map((id) => versionOf(id)));

    const responses = await Promise.all(ids.map((id, i) => patchTwelve(cookie, id, versions[i])));

    expect(responses.map((response) => response.status).sort()).toEqual([200, 429, 429]);
    const count = await rateLimitCount(userId, today);
    expect(count).toBe(242);
    expect(count).toBeLessThanOrEqual(250);
    // 増えた数と、増えた spot_change の行数が等しい
    expect(await countFeatureRows("spot_change")).toBe(12);
  });
});
