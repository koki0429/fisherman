import { env } from "cloudflare:workers";
import { vi } from "vitest";
import { app } from "../worker/app";

// Worker の UT 用のヘルパー（詳細設計 auth.md §2.1 #37・§6）。
// テストのアドレスは @example.com だけ（HNS-043 (5)）。トークンなどの値はテスト用の決まった文字列。

export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

// テストで使う env の BETTER_AUTH_URL の origin（要求の Origin に使う）
export function originOf(testEnv: Env): string {
  return new URL(testEnv.BETTER_AUTH_URL).origin;
}

function base64url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export interface GoogleUser {
  email: string;
  emailVerified?: boolean;
  sub?: string;
}

export interface MockGoogleOptions {
  // トークンの交換の応答の番号（既定は 200）
  tokenStatus?: number;
  // トークンの値の末尾（2 回目のログインで違う値を返すため）
  tokenSuffix?: string;
}

// Google のトークンの交換の偽物。ID トークンには本名・画像も入れる（保存されないことを確かめるため）。
// Better Auth 1.7.32 は、トークンの交換で受け取った ID トークンを、署名を確かめずに読む（C-02）ので、
// 署名は決まった文字列でよい。想定外の宛先への通信は unexpected に記録し、テストで空であることを確かめる。
export function mockGoogle(googleUser: GoogleUser, options: MockGoogleOptions = {}) {
  const unexpected: string[] = [];
  const suffix = options.tokenSuffix ?? "1";
  const idToken = [
    base64url({ alg: "RS256", kid: "test-key", typ: "JWT" }),
    base64url({
      iss: "https://accounts.google.com",
      aud: env.GOOGLE_CLIENT_ID,
      sub: googleUser.sub ?? "google-sub-0001",
      email: googleUser.email,
      email_verified: googleUser.emailVerified ?? true,
      name: "本名 太郎",
      given_name: "太郎",
      family_name: "本名",
      picture: "https://example.com/photo.png",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
    "test-signature",
  ].join(".");
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== GOOGLE_TOKEN_ENDPOINT) {
      unexpected.push(url);
      return Promise.reject(new Error("unexpected fetch in test"));
    }
    const status = options.tokenStatus ?? 200;
    const body =
      status === 200
        ? {
            access_token: `test-access-token-${suffix}`,
            refresh_token: `test-refresh-token-${suffix}`,
            id_token: idToken,
            expires_in: 3599,
            refresh_token_expires_in: 604799,
            scope: "openid https://www.googleapis.com/auth/userinfo.email",
            token_type: "Bearer",
          }
        : { error: "server_error" };
    return Promise.resolve(Response.json(body, { status }));
  });
  return { spy, unexpected };
}

// Set-Cookie の一覧を、次の要求の Cookie ヘッダーの値にする
export function toCookieHeader(response: Response, previous = ""): string {
  const jar = new Map<string, string>();
  for (const pair of previous.split("; ").filter((part) => part !== "")) {
    const [name = "", ...rest] = pair.split("=");
    jar.set(name, rest.join("="));
  }
  for (const setCookie of response.headers.getSetCookie()) {
    const [pair = ""] = setCookie.split(";");
    const [name = "", ...rest] = pair.split("=");
    const value = rest.join("=");
    if (value === "" || /max-age=0/iu.test(setCookie)) {
      jar.delete(name);
    } else {
      jar.set(name, value);
    }
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

// API-001 を呼ぶ（書き込みの元は正しい値）
export function startSignIn(testEnv: Env, body: unknown = { provider: "google" }) {
  return app.request(
    "/api/auth/sign-in/social",
    {
      method: "POST",
      headers: { Origin: originOf(testEnv), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    testEnv,
  );
}

export interface SignInOptions extends MockGoogleOptions {
  emailVerified?: boolean;
  sub?: string;
  // API-001 に送る本文（既定は { provider: "google" }）
  body?: unknown;
  // API-002 の要求に足すヘッダー（IP アドレス・ブラウザの情報など）
  callbackHeaders?: Record<string, string>;
}

// ログインの一連の操作（本物と同じ道）: API-001 → Google の URL から state を取る → API-002（Cookie を引き継ぐ）
export async function signIn(testEnv: Env, email: string, options: SignInOptions = {}) {
  const google = mockGoogle(
    { email, ...pick(options, "emailVerified", "sub") },
    pick(options, "tokenStatus", "tokenSuffix"),
  );
  try {
    const start = await startSignIn(testEnv, options.body);
    const { url } = await start.json<{ url: string }>();
    const state = new URL(url).searchParams.get("state") ?? "";
    const callback = await app.request(
      `/api/auth/callback/google?code=test-code&state=${encodeURIComponent(state)}`,
      { headers: { Cookie: toCookieHeader(start), ...options.callbackHeaders } },
      testEnv,
    );
    return {
      start,
      url,
      callback,
      cookie: toCookieHeader(callback),
      unexpected: google.unexpected,
    };
  } finally {
    google.spy.mockRestore();
  }
}

function pick<T extends object, K extends keyof T>(source: T, ...keys: K[]): Partial<Pick<T, K>> {
  const result: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

export type AuthTable = "user" | "session" | "account" | "verification";

// テーブルの行数（D1 を直接数える）
export async function countRows(table: AuthTable): Promise<number> {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).first<{ n: number }>();
  return row?.n ?? 0;
}

// ログインのテーブルを空にする（各テストの前に呼ぶ）
export async function resetAuthTables(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM "session"'),
    env.DB.prepare('DELETE FROM "account"'),
    env.DB.prepare('DELETE FROM "verification"'),
    env.DB.prepare('DELETE FROM "user"'),
  ]);
}

// 決まった SQL だけを失敗させる D1 の偽物（match(sql) が true の SQL だけ例外を投げ、ほかは本物の D1 に渡す）。
// ログインの確認は本物の D1 で通るので、ログインした状態で D1 のエラーの分岐を通せる（PR-4 の UT で使う）。
export function failingDb(
  db: D1Database,
  match: (sql: string) => boolean,
  message = "failingDb: query failed",
): D1Database {
  return new Proxy(db, {
    get(target, property, receiver) {
      if (property === "prepare") {
        return (sql: string) => {
          if (match(sql)) {
            throw new Error(message);
          }
          return target.prepare(sql);
        };
      }
      const value: unknown = Reflect.get(target, property, receiver);
      return typeof value === "function"
        ? (value as (...args: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}

// ログインして、同意した状態にする（表示名と同意の日時を D1 に直接入れる。API-011 自体の UT は me.test.ts）
export async function signInOnboarded(testEnv: Env, email: string, displayName = "テスト") {
  const result = await signIn(testEnv, email);
  await env.DB.prepare("UPDATE user SET display_name = ?, terms_accepted_at = ? WHERE email = ?")
    .bind(displayName, Date.now(), email)
    .run();
  return result;
}

// Cookie を付けて API を呼ぶ（書き込みは正しい Origin・Content-Type を既定にする）
export function apiRequest(
  testEnv: Env,
  path: string,
  options: {
    method?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: string;
  } = {},
) {
  const method = options.method ?? "GET";
  const headers: Record<string, string> =
    method === "GET" || method === "HEAD"
      ? {}
      : { Origin: originOf(testEnv), "Content-Type": "application/json" };
  if (options.cookie !== undefined) {
    headers.Cookie = options.cookie;
  }
  const init: RequestInit = { method, headers: { ...headers, ...options.headers } };
  if (options.body !== undefined) {
    init.body = options.body;
  }
  return app.request(path, init, testEnv);
}
