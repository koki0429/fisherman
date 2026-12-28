import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type ApiEntry, API_INVENTORY, isWrite } from "../test/api-inventory";
import {
  apiRequest,
  failingDb,
  originOf,
  resetAuthTables,
  signIn,
  signInOnboarded,
} from "../test/auth-helpers";
import {
  featureRowsSnapshot,
  insertCatch,
  insertReport,
  insertSpot,
  insertUser,
  resetFeatureTables,
  touchesFeatureTables,
  userIdOf,
} from "../test/feature-helpers";
import { app } from "./app";
import { rateLimit, spotChange } from "./db/schema";
import { maxBodyBytes } from "./middleware/body-limit";

// 全 API の確認の UT（詳細設計 features.md §6.1 UT-FT-010〜015。NFR-002）。
// test/api-inventory.ts の表のすべての行で確かめる。F3〜F5 は表に行を足すだけで、このファイルは変えない。
// テストのアドレスは @example.com だけ（HNS-043 (5)）。「行が変わらない」は D1 を直接読んで確かめる。

const MEMBER = "member@example.com";
const ADMIN = "admin@example.com";
const ORIGIN = originOf(env);
const encoder = new TextEncoder();

// 呼ぶときの名前（it.each の表示用）
function label(entry: ApiEntry): string {
  return `${entry.id} ${entry.method} ${entry.path}`;
}

function bodyOf(entry: ApiEntry): string {
  return JSON.stringify(entry.body ?? {});
}

// 一覧の 1 行を呼ぶ。headers で書き込みの Origin・Content-Type を上書きできる
function call(
  testEnv: Env,
  entry: ApiEntry,
  options: { cookie?: string; headers?: Record<string, string>; body?: string } = {},
) {
  const request: Parameters<typeof apiRequest>[2] = { method: entry.method };
  if (options.cookie !== undefined) {
    request.cookie = options.cookie;
  }
  if (options.headers !== undefined) {
    request.headers = options.headers;
  }
  if (isWrite(entry)) {
    request.body = options.body ?? bodyOf(entry);
  }
  return apiRequest(testEnv, entry.path, request);
}

// 本文を、JSON にしたときにちょうど size バイトにする
function jsonOfSize(size: number): string {
  const body = JSON.stringify({ pad: "x".repeat(size - encoder.encode('{"pad":""}').length) });
  expect(encoder.encode(body).length).toBe(size);
  return body;
}

// 5 つのテーブルに 1 行ずつ入れる（「行が変わらない」を、空のテーブルでなく行のある状態で確かめるため）
async function seedFeatureRows(email: string): Promise<void> {
  const userId = await userIdOf(email);
  const spotId = await insertSpot({ createdBy: userId });
  const catchId = await insertCatch({ spotId, userId });
  await insertReport({ targetType: "catch", targetId: catchId, spotId, reporterId: userId });
  const db = drizzle(env.DB);
  await db.insert(spotChange).values({
    id: crypto.randomUUID(),
    spotId,
    field: "created",
    newValue: "テストの釣り場",
    changedBy: userId,
    changedAt: new Date(),
  });
  await db
    .insert(rateLimit)
    .values({ userId, action: "spot_change_rows", day: "2026-12-28", count: 1 });
}

const writeRows = API_INVENTORY.filter(isWrite);
const adminRows = API_INVENTORY.filter((entry) => entry.admin);
const afterOnboardingRows = API_INVENTORY.filter((entry) => !entry.beforeOnboarding);
const usedRows = API_INVENTORY.filter((entry) => entry.usesFeatureTables);
const unusedRows = API_INVENTORY.filter((entry) => !entry.usesFeatureTables);

// /api/admin/* の知らないパス（運営者の API があるかを、運営者以外に区別して見せない。§2.3）
const unknownAdminRows: ApiEntry[] = [
  {
    id: "unknown",
    method: "GET",
    route: "/api/admin/unknown",
    path: "/api/admin/unknown",
    admin: true,
    beforeOnboarding: false,
    usesFeatureTables: false,
  },
  {
    id: "unknown",
    method: "PATCH",
    route: "/api/admin/unknown",
    path: "/api/admin/unknown",
    admin: true,
    beforeOnboarding: false,
    usesFeatureTables: false,
    body: { hidden: true },
  },
];

beforeEach(async () => {
  await resetFeatureTables();
  await resetAuthTables();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-FT-010: API の一覧が app.routes と一致する", () => {
  it("/api/auth/* とミドルウェアを除いた、メソッドとパスの組が完全に一致する", () => {
    const registered = new Set(
      app.routes
        .filter((route) => route.method !== "ALL" && !route.path.startsWith("/api/auth"))
        .map((route) => `${route.method} ${route.path}`),
    );
    const inventory = API_INVENTORY.map((entry) => `${entry.method} ${entry.route}`);

    // 一覧に同じ組が 2 回ない
    expect(new Set(inventory).size).toBe(inventory.length);
    expect([...registered].sort()).toEqual([...inventory].sort());
  });

  it("呼ぶときのパスは、ルートのパスの :名前 を埋めたもの", () => {
    for (const entry of API_INVENTORY) {
      const pattern = new RegExp(`^${entry.route.replaceAll(/:[a-zA-Z]+/gu, "[^/]+")}$`, "u");
      expect(entry.path).toMatch(pattern);
    }
  });
});

describe("UT-FT-011: ログインなしでは、すべての API が 401", () => {
  beforeEach(async () => {
    // 行を入れるための利用者（Cookie は使わない）
    await signInOnboarded(env, MEMBER);
    await seedFeatureRows(MEMBER);
  });

  // /api/admin/* の知らないパスも、requireAdmin（403）より先に 401 で止まる
  it.each([...API_INVENTORY, ...unknownAdminRows].map((entry) => [label(entry), entry] as const))(
    "%s は 401 unauthorized。行が変わらない",
    async (_label, entry) => {
      const before = await featureRowsSnapshot();

      const response = await call(env, entry);

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
      expect(await featureRowsSnapshot()).toEqual(before);
    },
  );

  // 書き込みの確認（③・本文の大きさ）より先に ① ② で止まる
  const variants = [
    ["Origin なし", { "Content-Type": "application/json" }, false],
    [
      "違う Origin",
      { Origin: "https://app.example.evil.test", "Content-Type": "application/json" },
      false,
    ],
    ["text/plain", { Origin: ORIGIN, "Content-Type": "text/plain" }, false],
    ["上限を超える本文", { Origin: ORIGIN, "Content-Type": "application/json" }, true],
  ] as const;

  describe.each(
    [...writeRows, ...unknownAdminRows.filter(isWrite)].map(
      (entry) => [label(entry), entry] as const,
    ),
  )("書き込み %s", (_label, entry) => {
    it.each(variants)("%s でも 401。行が変わらない", async (_variant, headers, oversized) => {
      const before = await featureRowsSnapshot();

      const response = await app.request(
        entry.path,
        {
          method: entry.method,
          headers,
          body: oversized ? jsonOfSize(maxBodyBytes(entry.method, entry.path) + 1) : bodyOf(entry),
        },
        env,
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });
  });
});

describe("UT-FT-012: 同意前は、API-010・011 以外が 403 onboarding_required", () => {
  it("API-010・011 だけが同意前でも呼べる行になっている", () => {
    expect(
      API_INVENTORY.filter((entry) => entry.beforeOnboarding).map((entry) => entry.id),
    ).toEqual(["API-010", "API-011"]);
  });

  it.each(afterOnboardingRows.map((entry) => [label(entry), entry] as const))(
    "%s は 403 onboarding_required。行が変わらない",
    async (_label, entry) => {
      await insertUser(ADMIN);
      await seedFeatureRows(ADMIN);
      const { cookie } = await signIn(env, MEMBER);
      const before = await featureRowsSnapshot();

      const response = await call(env, entry, { cookie });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "error", code: "onboarding_required" });
      expect(await featureRowsSnapshot()).toEqual(before);
    },
  );
});

describe("UT-FT-013: 同意済みの利用者の書き込みの、Origin・Content-Type・本文の大きさ", () => {
  // 運営者用の行は運営者で呼ぶ。メンバーで呼ぶと、違う Origin の 403 が requireAdmin の 403 でも通ってしまい、
  // Origin の確認が抜けても見つからない（運営者は requireAdmin を通ることを UT-FT-015 で確かめている）
  describe.each(writeRows.map((entry) => [label(entry), entry] as const))("%s", (_label, entry) => {
    const email = entry.admin ? ADMIN : MEMBER;
    let cookie = "";

    beforeEach(async () => {
      ({ cookie } = await signInOnboarded(env, email));
      await seedFeatureRows(email);
    });

    it("違う Origin は 403 forbidden。行が変わらない", async () => {
      const before = await featureRowsSnapshot();

      const response = await call(env, entry, {
        cookie,
        headers: { Origin: "https://app.example.evil.test" },
      });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });

    it("text/plain は 415 invalid_input。行が変わらない", async () => {
      const before = await featureRowsSnapshot();

      const response = await call(env, entry, {
        cookie,
        headers: { "Content-Type": "text/plain" },
      });

      expect(response.status).toBe(415);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });

    it("API ごとの上限を 1 バイト超える本文は 413 invalid_input。行が変わらない", async () => {
      const before = await featureRowsSnapshot();

      const response = await call(env, entry, {
        cookie,
        body: jsonOfSize(maxBodyBytes(entry.method, entry.path) + 1),
      });

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await featureRowsSnapshot()).toEqual(before);
    });
  });
});

describe("UT-FT-014: 本書のテーブルの SQL だけが失敗するとき", () => {
  const detail = `failingDb: feature query failed for ${ADMIN}`;
  let cookie = "";
  let brokenEnv: Env = env;

  beforeEach(async () => {
    ({ cookie } = await signInOnboarded(env, ADMIN, "運営テスト"));
    brokenEnv = { ...env, DB: failingDb(env.DB, touchesFeatureTables, detail) };
  });

  it("偽物の D1 は、本書のテーブルの SQL だけを失敗させる", () => {
    expect(touchesFeatureTables('select "id" from "spot" where "spot"."id" = ?')).toBe(true);
    expect(touchesFeatureTables("INSERT INTO rate_limit (user_id) VALUES (?)")).toBe(true);
    expect(touchesFeatureTables('select "spot_id" from "session"')).toBe(false);
    expect(touchesFeatureTables('select count(*) from "app_meta"')).toBe(false);
  });

  // 分岐なしで必ず確かめる。F3〜F5 で足す API はどれも本書のテーブルを使うので、
  // 新しい行に「使わない」の印を間違えて付けると、ここで失敗する
  it("本書のテーブルを使わない行は、既存の 4 本（API-010・011・090・091）とちょうど一致する", () => {
    expect(unusedRows.map((entry) => entry.id).sort()).toEqual([
      "API-010",
      "API-011",
      "API-090",
      "API-091",
    ]);
  });

  // 空の表で it.each を呼ばない（F1 は 0 件。F3 から行が増えると、このファイルを変えずに動く）
  if (usedRows.length > 0) {
    it.each(usedRows.map((entry) => [label(entry), entry] as const))(
      "%s は 500 internal。ログは決まった文だけ",
      async (_label, entry) => {
        const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

        const response = await call(brokenEnv, entry, { cookie });

        expect(response.status).toBe(500);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
        const text = await response.text();
        expect(JSON.parse(text)).toEqual({ status: "error", code: "internal" });
        expect(text).not.toContain("failingDb");
        expect(consoleError.mock.calls).toEqual([["unexpected error"]]);
      },
    );
  }

  it.each(unusedRows.map((entry) => [label(entry), entry] as const))(
    "%s は、偽物の D1 でもふだんと同じ応答で、console.error が呼ばれない",
    async (_label, entry) => {
      const normal = await call(env, entry, { cookie });
      const normalStatus = normal.status;
      const normalBody: unknown = await normal.json();
      const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

      const response = await call(brokenEnv, entry, { cookie });

      expect(response.status).toBe(normalStatus);
      expect(await response.json()).toEqual(normalBody);
      expect(consoleError).not.toHaveBeenCalled();
    },
  );
});

describe("UT-FT-015: 運営者の API と /api/admin/* の知らないパス", () => {
  it.each([...adminRows, ...unknownAdminRows].map((entry) => [label(entry), entry] as const))(
    "メンバー（運営者でない）の %s は 403 forbidden。行が変わらない",
    async (_label, entry) => {
      const { cookie } = await signInOnboarded(env, MEMBER);
      await seedFeatureRows(MEMBER);
      const before = await featureRowsSnapshot();

      const response = await call(env, entry, { cookie });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
      expect(await featureRowsSnapshot()).toEqual(before);
    },
  );

  it.each(unknownAdminRows.map((entry) => [label(entry), entry] as const))(
    "運営者の %s は 404 not_found",
    async (_label, entry) => {
      const { cookie } = await signInOnboarded(env, ADMIN);

      const response = await call(env, entry, { cookie });

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ status: "error", code: "not_found" });
    },
  );
});
