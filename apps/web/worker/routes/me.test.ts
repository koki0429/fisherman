import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  failingDb,
  resetAuthTables,
  signIn,
  signInOnboarded,
} from "../../test/auth-helpers";

// API-010・API-011 の UT（詳細設計 auth.md §4.2・§4.3・§6.1）。保存の確認は D1 を直接読む。
// テストのアドレスは @example.com だけ（HNS-043 (5)）。

const MEMBER = "member@example.com";
const ADMIN = "admin@example.com";
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

interface UserRow {
  display_name: string | null;
  terms_accepted_at: number | null;
}

interface SessionRow {
  expires_at: number;
  ip_address: string | null;
  user_agent: string | null;
}

async function userRow(email = MEMBER): Promise<UserRow | null> {
  return env.DB.prepare("SELECT display_name, terms_accepted_at FROM user WHERE email = ?")
    .bind(email)
    .first<UserRow>();
}

function getMe(cookie: string, headers: Record<string, string> = {}) {
  return apiRequest(env, "/api/me", { cookie, headers });
}

function postOnboarding(cookie: string, body: string) {
  return apiRequest(env, "/api/me/onboarding", { method: "POST", cookie, body });
}

beforeEach(async () => {
  await resetAuthTables();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-AU-016: セッションの期限の延長", () => {
  it("残り 6 日 − 1 分のセッションで GET /api/me → 7 日後に延び、IP・UA は空のまま。新しい Set-Cookie がある", async () => {
    const { cookie } = await signIn(env, MEMBER);
    await env.DB.prepare("UPDATE session SET expires_at = ?")
      .bind(Date.now() + 6 * DAY_MS - MINUTE_MS)
      .run();
    const before = Date.now();

    const response = await getMe(cookie, {
      "CF-Connecting-IP": "203.0.113.10",
      "X-Forwarded-For": "203.0.113.10",
      "User-Agent": "Mozilla/5.0 (test browser)",
    });

    expect(response.status).toBe(200);
    const session = await env.DB.prepare(
      "SELECT expires_at, ip_address, user_agent FROM session",
    ).first<SessionRow>();
    const expected = before + 7 * DAY_MS;
    expect(session?.expires_at).toBeGreaterThanOrEqual(expected - MINUTE_MS);
    expect(session?.expires_at).toBeLessThanOrEqual(expected + MINUTE_MS);
    expect(session).toMatchObject({ ip_address: null, user_agent: null });
    const renewed = response.headers
      .getSetCookie()
      .find((setCookie) => setCookie.startsWith("__Secure-fisherman.session_token="));
    expect(renewed).toBeDefined();
    expect(renewed).toMatch(/Max-Age=604800/u);
  });

  it("延長が要らないときは Set-Cookie を付けない", async () => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await getMe(cookie);

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe("UT-AU-037: 同意前の GET /api/me", () => {
  it("200。displayName: null・onboarded: false・isAdmin: false。メール・ID・本名の項目がない", async () => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await getMe(cookie);

    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      status: "ok",
      displayName: null,
      onboarded: false,
      isAdmin: false,
    });
    expect(text).not.toContain(MEMBER);
    expect(text).not.toContain("本名");
  });
});

describe("UT-AU-038: 同意と表示名の登録", () => {
  it("200。前後の空白を取って保存し、日時は今。そのあと /api/health が 200、/api/me が onboarded: true", async () => {
    const { cookie } = await signIn(env, MEMBER);
    const before = Date.now();

    const response = await postOnboarding(
      cookie,
      JSON.stringify({ acceptTerms: true, displayName: " 太郎 " }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    const row = await userRow();
    expect(row?.display_name).toBe("太郎");
    expect(row?.terms_accepted_at).toBeGreaterThanOrEqual(before - MINUTE_MS);
    expect(row?.terms_accepted_at).toBeLessThanOrEqual(Date.now() + MINUTE_MS);
    expect((await apiRequest(env, "/api/health", { cookie })).status).toBe(200);
    expect(await (await getMe(cookie)).json()).toEqual({
      status: "ok",
      displayName: "太郎",
      onboarded: true,
      isAdmin: false,
    });
  });
});

describe("UT-AU-039: acceptTerms", () => {
  it.each([
    ["false", { acceptTerms: false, displayName: "太郎" }],
    ["ない", { displayName: "太郎" }],
    ['"true"', { acceptTerms: "true", displayName: "太郎" }],
    ["1", { acceptTerms: 1, displayName: "太郎" }],
  ])("%s なら 400 invalid_input。行が変わらない", async (_label, body) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await postOnboarding(cookie, JSON.stringify(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await userRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-040: 表示名の文字数・バイト数・文字列でない値", () => {
  it.each<[string, unknown, number]>([
    ["空文字", "", 400],
    ["全角と半角の空白だけ", "\u3000 ", 400],
    ["1 文字", "a", 200],
    ["半角 20 文字", "a".repeat(20), 200],
    ["半角 21 文字", "a".repeat(21), 400],
    ["日本語 20 文字（60 バイト）", "釣".repeat(20), 200],
    ["絵文字の家族 3 個（54 バイト）", FAMILY.repeat(3), 200],
    ["絵文字の家族 4 個（72 バイト）", FAMILY.repeat(4), 400],
    ["JSON の数値 123", 123, 400],
    ["null", null, 400],
    ["ない", undefined, 400],
  ])("%s → %i", async (_label, displayName, status) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await postOnboarding(
      cookie,
      JSON.stringify({ acceptTerms: true, displayName }),
    );

    expect(response.status).toBe(status);
    const row = await userRow();
    if (status === 200) {
      expect(row?.display_name).toBe(displayName);
    } else {
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(row).toEqual({ display_name: null, terms_accepted_at: null });
    }
  });
});

describe("UT-AU-041: 本文が JSON のオブジェクトでない", () => {
  it.each([
    ["JSON でない", "acceptTerms=true"],
    ["配列", JSON.stringify([true, "太郎"])],
    ["null", "null"],
  ])("%s なら 400 invalid_input", async (_label, body) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await postOnboarding(cookie, body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await userRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-042: 二重送信", () => {
  it("同意済みでもう一度送ると 409 conflict。表示名と日時が変わらない", async () => {
    const { cookie } = await signIn(env, MEMBER);
    await postOnboarding(cookie, JSON.stringify({ acceptTerms: true, displayName: "太郎" }));
    const first = await userRow();

    const response = await postOnboarding(
      cookie,
      JSON.stringify({ acceptTerms: true, displayName: "次郎" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ status: "error", code: "conflict" });
    expect(first?.display_name).toBe("太郎");
    expect(await userRow()).toEqual(first);
  });
});

describe("UT-AU-043: 運営者か", () => {
  it.each([
    [ADMIN, true],
    [MEMBER, false],
  ])("%s の isAdmin は %s", async (email, isAdmin) => {
    const { cookie } = await signInOnboarded(env, email);

    const response = await getMe(cookie);

    expect(await response.json()).toEqual({
      status: "ok",
      displayName: "テスト",
      onboarded: true,
      isAdmin,
    });
  });
});

describe("UT-AU-044: 表示名を保存する SQL の D1 のエラー", () => {
  it("500 internal。ログは決まった文とエラーの種類だけで、メール・表示名がない", async () => {
    const { cookie } = await signIn(env, MEMBER);
    const brokenEnv: Env = {
      ...env,
      DB: failingDb(
        env.DB,
        (sql) => /^update "user"/iu.test(sql) && sql.includes("display_name"),
        `D1_ERROR: failed for ${MEMBER} 秘密の名前`,
      ),
    };
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await apiRequest(brokenEnv, "/api/me/onboarding", {
      method: "POST",
      cookie,
      body: JSON.stringify({ acceptTerms: true, displayName: "秘密の名前" }),
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ status: "error", code: "internal" });
    expect(consoleError).toHaveBeenCalledTimes(1);
    const call: unknown[] = consoleError.mock.calls[0] ?? [];
    expect(call).toEqual(["me route failed", expect.stringMatching(/^[A-Za-z]*Error$/u)]);
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).not.toContain(MEMBER);
    expect(logged).not.toContain("秘密の名前");
    expect(await userRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-055: 表示名の使えない文字", () => {
  it.each([
    ["NUL", "太\u0000郎"],
    ["途中の改行", "太\n郎"],
    ["途中のタブ", "太\t郎"],
    ["DEL（U+007F）", "a\u007Fb"],
    ["U+009F", "a\u009Fb"],
    ["U+202E", "\u202Eabc"],
    ["U+202A", "a\u202Ab"],
    ["U+2066", "a\u2066b"],
    ["U+2069", "a\u2069b"],
    ["U+200E", "a\u200Eb"],
    ["U+200F", "a\u200Fb"],
    ["U+061C", "a\u061Cb"],
    ["対になっていないサロゲート", "太\uD83D郎"],
    ["見た目が空（ZWJ と U+200B だけ）", "\u200D\u200B"],
  ])("%s は 400 invalid_input。行が変わらない", async (_label, displayName) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await postOnboarding(
      cookie,
      JSON.stringify({ acceptTerms: true, displayName }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await userRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });

  it.each([
    ["U+2029（範囲の外）", "a\u2029b", "a\u2029b"],
    ["U+2065（範囲の外）", "a\u2065b", "a\u2065b"],
    ["前後だけの改行", " 太郎\n", "太郎"],
    ["ZWJ を含む絵文字の家族", FAMILY, FAMILY],
    ["幅のない文字を含むが、見える文字もある", "太\u200B郎", "太\u200B郎"],
  ])("%s は 200 で保存される", async (_label, displayName, saved) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await postOnboarding(
      cookie,
      JSON.stringify({ acceptTerms: true, displayName }),
    );

    expect(response.status).toBe(200);
    expect((await userRow())?.display_name).toBe(saved);
  });
});

describe("UT-AU-056: ログアウトのあとの同じ Cookie", () => {
  it("GET /api/me が 401 unauthorized", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    const signOut = await apiRequest(env, "/api/auth/sign-out", {
      method: "POST",
      cookie,
      body: "{}",
    });
    expect(signOut.status).toBe(200);

    const response = await getMe(cookie);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
  });
});
