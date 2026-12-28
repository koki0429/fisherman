import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  countRows,
  mockGoogle,
  originOf,
  resetAuthTables,
  signIn,
  startSignIn,
  toCookieHeader,
} from "../../test/auth-helpers";
import { app } from "../app";

// /api/auth/* の UT（詳細設計 auth.md §6.1。PR-3 の分）。Better Auth を通し、D1 の行を直接読んで確かめる。
// テストのアドレスは @example.com だけ（HNS-043 (5)）。Google への通信は test/auth-helpers.ts の偽物。

const MEMBER = "member@example.com";
const STRANGER = "stranger@example.com";
const ORIGIN = originOf(env);
const JSON_HEADERS = { Origin: ORIGIN, "Content-Type": "application/json" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

interface UserRow {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

interface AccountRow {
  id: string;
  account_id: string;
  provider_id: string;
  user_id: string;
  access_token: string | null;
  refresh_token: string | null;
  id_token: string | null;
  access_token_expires_at: number | null;
  refresh_token_expires_at: number | null;
  scope: string | null;
  password: string | null;
}

interface SessionRow {
  id: string;
  token: string;
  user_id: string;
  expires_at: number;
  ip_address: string | null;
  user_agent: string | null;
}

async function rows<T>(table: "user" | "account" | "session"): Promise<T[]> {
  const { results } = await env.DB.prepare(`SELECT * FROM "${table}"`).all<T>();
  return results;
}

async function rowCounts() {
  return {
    user: await countRows("user"),
    account: await countRows("account"),
    session: await countRows("session"),
  };
}

function locationPath(response: Response): string {
  return new URL(response.headers.get("Location") ?? "", ORIGIN).pathname;
}

function expectAccountEmpty(account: AccountRow | undefined) {
  expect(account).toMatchObject({
    access_token: null,
    refresh_token: null,
    id_token: null,
    access_token_expires_at: null,
    refresh_token_expires_at: null,
    scope: null,
    password: null,
  });
}

// 要求に付ける IP アドレス・ブラウザの情報（保存されないことを確かめる）
const CLIENT_HEADERS = {
  "CF-Connecting-IP": "203.0.113.10",
  "X-Forwarded-For": "203.0.113.10",
  "User-Agent": "Mozilla/5.0 (test browser)",
};

beforeEach(async () => {
  await resetAuthTables();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-AU-012: API-001 の応答の Google の URL", () => {
  it("送り先は Google、範囲は openid email だけ、select_account。verification が 1 行増える", async () => {
    const response = await startSignIn(env);

    expect(response.status).toBe(200);
    const body = await response.json<{ url: string; redirect: boolean }>();
    expect(body.redirect).toBe(true);
    const url = new URL(body.url);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe("openid email");
    expect(url.searchParams.get("prompt")).toBe("select_account");
    expect(url.searchParams.has("include_granted_scopes")).toBe(false);
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/callback/google`);
    expect(await countRows("verification")).toBe(1);
  });
});

describe("UT-AU-013・014: 許可アドレスでの 1 回目のログイン", () => {
  it("UT-AU-013: / に移り、行は 1 つずつ。本名・画像・トークン・IP・ブラウザの情報は空", async () => {
    const before = Date.now();
    const { callback, unexpected } = await signIn(env, MEMBER, { callbackHeaders: CLIENT_HEADERS });

    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe("/");
    expect(unexpected).toEqual([]);
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 1 });

    const [user] = await rows<UserRow>("user");
    expect(user).toMatchObject({ name: "", email: MEMBER, image: null });
    expect(user?.id).toMatch(UUID);

    const [account] = await rows<AccountRow>("account");
    expect(account).toMatchObject({
      account_id: "google-sub-0001",
      provider_id: "google",
      user_id: user?.id,
    });
    expect(account?.id).toMatch(UUID);
    expectAccountEmpty(account);

    const [session] = await rows<SessionRow>("session");
    expect(session).toMatchObject({ user_id: user?.id, ip_address: null, user_agent: null });
    expect(session?.id).toMatch(UUID);
    const expected = before + 7 * DAY_MS;
    expect(session?.expires_at).toBeGreaterThanOrEqual(expected - MINUTE_MS);
    expect(session?.expires_at).toBeLessThanOrEqual(expected + MINUTE_MS);
  });

  it("UT-AU-014: セッションの Cookie は HttpOnly・Secure・SameSite=Lax、名前は __Secure- で始まる", async () => {
    const { callback } = await signIn(env, MEMBER);

    const sessionCookie = callback.headers
      .getSetCookie()
      .find((cookie) => cookie.includes("session_token="));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie?.startsWith("__Secure-fisherman.session_token=")).toBe(true);
    expect(sessionCookie).toMatch(/; HttpOnly/u);
    expect(sessionCookie).toMatch(/; Secure/u);
    expect(sessionCookie).toMatch(/; SameSite=Lax/u);
  });
});

describe("UT-AU-015: 2 回目のログイン", () => {
  it("user・account は 1 行のまま、session は 2 行。どの列も空のまま", async () => {
    await signIn(env, MEMBER, { callbackHeaders: CLIENT_HEADERS });
    const second = await signIn(env, MEMBER, {
      tokenSuffix: "2",
      callbackHeaders: CLIENT_HEADERS,
    });

    expect(second.callback.status).toBe(302);
    expect(second.callback.headers.get("Location")).toBe("/");
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 2 });
    const [user] = await rows<UserRow>("user");
    expect(user).toMatchObject({ name: "", image: null });
    const [account] = await rows<AccountRow>("account");
    expectAccountEmpty(account);
    for (const session of await rows<SessionRow>("session")) {
      expect(session).toMatchObject({ ip_address: null, user_agent: null });
    }
  });
});

describe("UT-AU-017・018: 許可していない・確認済みでないアドレス", () => {
  it("UT-AU-017: 許可していないアドレスは /not-invited に移り、行が増えない", async () => {
    const { callback } = await signIn(env, STRANGER);

    expect(callback.status).toBe(302);
    expect(locationPath(callback)).toBe("/not-invited");
    expect(await rowCounts()).toEqual({ user: 0, account: 0, session: 0 });
  });

  it("UT-AU-018: Google が email_verified: false を返すと /not-invited に移り、行が増えない", async () => {
    const { callback } = await signIn(env, MEMBER, { emailVerified: false });

    expect(callback.status).toBe(302);
    expect(locationPath(callback)).toBe("/not-invited");
    expect(await rowCounts()).toEqual({ user: 0, account: 0, session: 0 });
  });
});

describe("UT-AU-019: 許可から外した人の 2 回目のログイン", () => {
  it("/not-invited に移り、session が増えない。account のトークンは空のまま", async () => {
    await signIn(env, MEMBER);
    const removedEnv: Env = { ...env, ALLOWED_EMAILS: "admin@example.com" };

    const { callback } = await signIn(removedEnv, MEMBER, { tokenSuffix: "2" });

    expect(callback.status).toBe(302);
    expect(locationPath(callback)).toBe("/not-invited");
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 1 });
    const [account] = await rows<AccountRow>("account");
    expectAccountEmpty(account);
  });
});

describe("UT-AU-020: 大文字と小文字の違い", () => {
  it("Google が A@Example.COM の形で返しても、許可アドレスの a@example.com でログインできる", async () => {
    const { callback } = await signIn(env, "Member@Example.COM");

    expect(callback.status).toBe(302);
    expect(callback.headers.get("Location")).toBe("/");
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 1 });
  });
});

describe("UT-AU-021: 戻りの異常", () => {
  async function callbackWith(query: string, cookie: string) {
    return app.request(`/api/auth/callback/google?${query}`, { headers: { Cookie: cookie } }, env);
  }

  it.each([
    ["state が違う", (state: string) => `code=test-code&state=${state}-wrong`],
    ["state がない", () => "code=test-code"],
    [
      "Google が error=access_denied で戻す",
      (state: string) => `error=access_denied&state=${state}`,
    ],
  ])("%s なら /not-invited に移り、行が増えない", async (_label, query) => {
    const google = mockGoogle({ email: MEMBER });
    const start = await startSignIn(env);
    const { url } = await start.json<{ url: string }>();
    const state = new URL(url).searchParams.get("state") ?? "";

    const callback = await callbackWith(query(state), toCookieHeader(start));

    expect(callback.status).toBe(302);
    expect(locationPath(callback)).toBe("/not-invited");
    expect(await rowCounts()).toEqual({ user: 0, account: 0, session: 0 });
    expect(google.unexpected).toEqual([]);
  });

  it("Google のトークンの交換が 500 なら /not-invited に移り、行が増えない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { callback } = await signIn(env, MEMBER, { tokenStatus: 500 });

    expect(callback.status).toBe(302);
    expect(locationPath(callback)).toBe("/not-invited");
    expect(await rowCounts()).toEqual({ user: 0, account: 0, session: 0 });
  });
});

describe("UT-AU-022: ログインのあとの verification", () => {
  it("使い終わった行が残っていない", async () => {
    await signIn(env, MEMBER);

    expect(await countRows("verification")).toBe(0);
  });
});

describe("UT-AU-023: /api/auth/* の 3 本以外は 404", () => {
  const notFound: [string, string][] = [
    ["GET", "/api/auth/get-session"],
    ["POST", "/api/auth/update-user"],
    ["POST", "/api/auth/sign-up/email"],
    ["POST", "/api/auth/sign-in/email"],
    ["POST", "/api/auth/delete-user"],
    ["GET", "/api/auth/list-sessions"],
    ["GET", "/api/auth/error"],
    ["GET", "/api/auth/ok"],
    ["GET", "/api/auth/sign-in/social"],
    ["POST", "/api/auth/callback/google"],
    ["GET", "/api/auth/callback/github"],
  ];

  async function send(method: string, path: string, cookie?: string) {
    const headers: Record<string, string> = { ...JSON_HEADERS };
    if (cookie !== undefined) {
      headers.Cookie = cookie;
    }
    const init: RequestInit = { method, headers };
    if (method === "POST") {
      init.body = JSON.stringify({ name: "本名", image: "https://example.com/photo.png" });
    }
    return app.request(path, init, env);
  }

  it.each(notFound)("ログインなしで %s %s は 404 not_found", async (method, path) => {
    const response = await send(method, path);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });

  it.each(notFound)("ログインした状態で %s %s は 404 not_found", async (method, path) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await send(method, path, cookie);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });

  it("POST /api/auth/update-user のあと、user の名前と画像は空のまま", async () => {
    const { cookie } = await signIn(env, MEMBER);

    await send("POST", "/api/auth/update-user", cookie);

    const [user] = await rows<UserRow>("user");
    expect(user).toMatchObject({ name: "", image: null });
  });
});

describe("UT-AU-024: API-001 の書き込みの元", () => {
  it.each([
    ["Origin なし", { "Content-Type": "application/json" }, 403, "forbidden"],
    [
      "違う Origin",
      { Origin: "https://app.example.evil.test", "Content-Type": "application/json" },
      403,
      "forbidden",
    ],
    ["text/plain", { Origin: ORIGIN, "Content-Type": "text/plain" }, 415, "invalid_input"],
  ])("%s なら %i。verification が増えない", async (_label, headers, status, code) => {
    const response = await app.request(
      "/api/auth/sign-in/social",
      { method: "POST", headers, body: JSON.stringify({ provider: "google" }) },
      env,
    );

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ status: "error", code });
    expect(await countRows("verification")).toBe(0);
  });
});

describe("UT-AU-025: API-001 の本文", () => {
  it.each([
    ["JSON でない", "provider=google"],
    ['provider: "github"', JSON.stringify({ provider: "github" })],
    ["配列", JSON.stringify(["google"])],
    ["null", "null"],
    ["文字列", JSON.stringify("google")],
    ["provider がない", JSON.stringify({ callbackURL: "/" })],
  ])("%s なら 400 invalid_input。verification が増えない", async (_label, body) => {
    const response = await app.request(
      "/api/auth/sign-in/social",
      { method: "POST", headers: JSON_HEADERS, body },
      env,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await countRows("verification")).toBe(0);
  });
});

describe("UT-AU-026: API-001 に送られた余分な項目は Better Auth に渡さない", () => {
  const body = {
    provider: "google",
    scopes: ["profile"],
    callbackURL: "https://evil.test/",
    errorCallbackURL: "https://evil.test/error",
    loginHint: "someone@example.com",
    requestSignUp: true,
    idToken: { token: "header.payload.signature" },
  };

  it("範囲は openid email だけで、ID トークンでのログインは起きない", async () => {
    const response = await startSignIn(env, body);

    expect(response.status).toBe(200);
    const { url } = await response.json<{ url: string }>();
    const google = new URL(url);
    expect(google.searchParams.get("scope")).toBe("openid email");
    expect(google.searchParams.has("login_hint")).toBe(false);
    expect(await countRows("session")).toBe(0);
    expect(response.headers.getSetCookie().some((c) => c.includes("session_token="))).toBe(false);
  });

  it("ログインのあとの戻り先は /", async () => {
    const { callback } = await signIn(env, MEMBER, { body });

    expect(callback.headers.get("Location")).toBe("/");
  });

  it("許可していないアドレスでの戻り先は /not-invited（送られた errorCallbackURL ではない）", async () => {
    const { callback } = await signIn(env, STRANGER, { body });

    expect(locationPath(callback)).toBe("/not-invited");
    expect(callback.headers.get("Location")?.startsWith("/not-invited")).toBe(true);
  });
});

describe("UT-AU-035: Cache-Control: no-store（/api/auth/* の分。ほかの API の分は worker/app.test.ts）", () => {
  it("API-001〜003 の応答と、/api/auth/* の 400・403・404・415、ログインなしの /api/* の 401", async () => {
    const { start, callback, cookie } = await signIn(env, MEMBER);
    const signOut = await app.request(
      "/api/auth/sign-out",
      { method: "POST", headers: { ...JSON_HEADERS, Cookie: cookie }, body: "{}" },
      env,
    );
    const responses = [
      start,
      callback,
      signOut,
      await app.request(
        "/api/auth/sign-in/social",
        { method: "POST", headers: JSON_HEADERS, body: "{" },
        env,
      ),
      await app.request("/api/auth/sign-out", { method: "POST" }, env),
      await app.request("/api/auth/get-session", {}, env),
      await app.request(
        "/api/auth/sign-out",
        { method: "POST", headers: { Origin: ORIGIN, "Content-Type": "text/plain" } },
        env,
      ),
      await app.request("/api/health", {}, env),
      await app.request("/api/does-not-exist", {}, env),
    ];

    expect(responses.map((response) => response.status)).toEqual([
      200, 302, 200, 400, 403, 404, 415, 401, 401,
    ]);
    for (const response of responses) {
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});

describe("UT-AU-045・046: ログアウト（API-003）", () => {
  function signOut(headers: Record<string, string>) {
    return app.request("/api/auth/sign-out", { method: "POST", headers, body: "{}" }, env);
  }

  it("UT-AU-045: 200。その session の行が消え、Cookie を消す Set-Cookie がある", async () => {
    const { cookie } = await signIn(env, MEMBER);
    expect(await countRows("session")).toBe(1);

    const response = await signOut({ ...JSON_HEADERS, Cookie: cookie });

    expect(response.status).toBe(200);
    expect(await countRows("session")).toBe(0);
    const cleared = response.headers
      .getSetCookie()
      .find((setCookie) => setCookie.startsWith("__Secure-fisherman.session_token="));
    expect(cleared).toMatch(/^__Secure-fisherman\.session_token=;/u);
    expect(cleared).toMatch(/Max-Age=0/u);
  });

  it("UT-AU-046: Origin なしなら 403 で、session が残る", async () => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await signOut({ "Content-Type": "application/json", Cookie: cookie });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
    expect(await countRows("session")).toBe(1);
  });

  it("UT-AU-046: ログインなしで呼ぶと 200（500 にならない）。行は変わらない", async () => {
    await signIn(env, MEMBER);

    const response = await signOut(JSON_HEADERS);

    expect(response.status).toBe(200);
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 1 });
  });

  // Better Auth 1.7.32 は、期限切れでも Cookie のトークンの session の行を消す（その行だけ）。
  // 詳細設計 §6.1 の UT-AU-046 はこの動きに合わせて直した（2026-12-28 PM 判断）
  it("UT-AU-046: 期限切れのセッションで呼ぶと 200（500 にならない）。その Cookie の session の行だけが消え、user・account・ほかの session は変わらない", async () => {
    const { cookie } = await signIn(env, MEMBER);
    const [expired] = await rows<SessionRow>("session");
    await signIn(env, MEMBER, { tokenSuffix: "2" });
    await env.DB.prepare("UPDATE session SET expires_at = ? WHERE id = ?")
      .bind(Date.now() - MINUTE_MS, expired?.id)
      .run();
    const other = (await rows<SessionRow>("session")).find((session) => session.id !== expired?.id);
    const [userBefore] = await rows<UserRow>("user");
    const [accountBefore] = await rows<AccountRow>("account");

    const response = await signOut({ ...JSON_HEADERS, Cookie: cookie });

    expect(response.status).toBe(200);
    expect(await rowCounts()).toEqual({ user: 1, account: 1, session: 1 });
    expect(other).toBeDefined();
    expect(await rows<SessionRow>("session")).toEqual([other]);
    expect(await rows<UserRow>("user")).toEqual([userBefore]);
    expect(await rows<AccountRow>("account")).toEqual([accountBefore]);
  });
});

describe("UT-AU-050: ログインを止めたときのログにメールアドレスがない", () => {
  function captureConsole() {
    const calls: unknown[][] = [];
    for (const method of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        calls.push(args);
      });
    }
    return calls;
  }

  function stringify(value: unknown): string {
    if (value instanceof Error) {
      return `${value.message} ${value.stack ?? ""}`;
    }
    return typeof value === "string" ? value : JSON.stringify(value);
  }

  it("UT-AU-017 の手順（許可していないアドレス）", async () => {
    const calls = captureConsole();

    const { callback } = await signIn(env, STRANGER);

    expect(locationPath(callback)).toBe("/not-invited");
    const logged = calls.flat().map(stringify).join("\n");
    expect(logged).not.toContain(STRANGER);
    expect(logged).not.toContain("@example.com");
  });

  it("UT-AU-019 の手順（許可から外した人の 2 回目）", async () => {
    await signIn(env, MEMBER);
    const calls = captureConsole();

    const { callback } = await signIn({ ...env, ALLOWED_EMAILS: "admin@example.com" }, MEMBER);

    expect(locationPath(callback)).toBe("/not-invited");
    const logged = calls.flat().map(stringify).join("\n");
    expect(logged).not.toContain(MEMBER);
    expect(logged).not.toContain("@example.com");
  });
});
