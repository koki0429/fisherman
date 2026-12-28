import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  countRows,
  failingDb,
  originOf,
  resetAuthTables,
  signIn,
  signInOnboarded,
} from "../test/auth-helpers";
import { app } from "./app";
import { MAX_REQUEST_BODY_BYTES } from "./middleware/body-limit";

// /api/auth/* 以外の API に共通の確認の UT（詳細設計 auth.md §3.2・§3.3・§6.1）。
// テストのアドレスは @example.com だけ（HNS-043 (5)）。保存の確認は D1 を直接読む。

const MEMBER = "member@example.com";
const ORIGIN = originOf(env);
const ONBOARDING_BODY = JSON.stringify({ acceptTerms: true, displayName: "太郎" });

interface UserRow {
  display_name: string | null;
  terms_accepted_at: number | null;
}

async function memberRow(): Promise<UserRow | null> {
  return env.DB.prepare("SELECT display_name, terms_accepted_at FROM user WHERE email = ?")
    .bind(MEMBER)
    .first<UserRow>();
}

function sessionCookieValue(cookie: string): string {
  const pair = cookie.split("; ").find((part) => part.includes("session_token="));
  return pair?.slice(pair.indexOf("=") + 1) ?? "";
}

beforeEach(async () => {
  await resetAuthTables();
  await env.DB.prepare("DELETE FROM app_meta").run();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("UT-AU-057: health（ログインして同意した状態）", () => {
  it("GET /api/health は 200 { status: ok }", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);

    const response = await apiRequest(env, "/api/health", { cookie });

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("GET /api/health/db は、app_meta が 0 行なら appMetaRows: 0", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);

    const response = await apiRequest(env, "/api/health/db", { cookie });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", appMetaRows: 0 });
  });

  it("GET /api/health/db は、app_meta が 2 行なら appMetaRows: 2", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    await env.DB.prepare("INSERT INTO app_meta (key, value) VALUES (?, ?), (?, ?)")
      .bind("schema", "1", "region", "cebu")
      .run();

    const response = await apiRequest(env, "/api/health/db", { cookie });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", appMetaRows: 2 });
  });

  it("app_meta を読む SQL だけが失敗すると 503 { status: error, code: internal }。中身を本文に出さない", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const detail = "D1_ERROR: no such table: app_meta";
    const brokenEnv: Env = {
      ...env,
      DB: failingDb(env.DB, (sql) => sql.includes('"app_meta"'), detail),
    };

    const response = await apiRequest(brokenEnv, "/api/health/db", { cookie });

    expect(response.status).toBe(503);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ status: "error", code: "internal" });
    expect(text).not.toContain("D1_ERROR");
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith("DB health check failed", expect.any(Error));
  });

  it("GET /api/does-not-exist は 404 { status: error, code: not_found }", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);

    const response = await apiRequest(env, "/api/does-not-exist", { cookie });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });
});

describe("UT-AU-027: ログインなしでは、登録されているすべての API とない API が 401", () => {
  // app.routes から /api/auth/* 以外のルートを列挙する（ミドルウェアの "ALL" は除く）。
  // 以後の機能の PR で API を足すと、ここで自動で対象に入る
  const routes = app.routes
    .filter((route) => route.method !== "ALL" && !route.path.startsWith("/api/auth"))
    .map((route): [string, string] => [route.method, route.path]);

  it("いまの API が対象に入っている", () => {
    expect(routes).toEqual(
      expect.arrayContaining([
        ["GET", "/api/health"],
        ["GET", "/api/health/db"],
        ["GET", "/api/me"],
        ["POST", "/api/me/onboarding"],
      ]),
    );
  });

  it.each([...routes, ["GET", "/api/does-not-exist"]])(
    "%s %s は 401 unauthorized",
    async (method, path) => {
      const response = await apiRequest(
        env,
        path,
        method === "GET" ? { method } : { method, body: ONBOARDING_BODY },
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
    },
  );
});

describe("UT-AU-028: ログインなしの書き込みは、Origin・Content-Type より先に 401", () => {
  it.each([
    ["Origin なし", { "Content-Type": "application/json" }],
    [
      "違う Origin",
      { Origin: "https://app.example.evil.test", "Content-Type": "application/json" },
    ],
    ["text/plain", { Origin: ORIGIN, "Content-Type": "text/plain" }],
  ])("%s でも 401。保存されない", async (_label, headers) => {
    await signIn(env, MEMBER);

    const response = await app.request(
      "/api/me/onboarding",
      { method: "POST", headers, body: ONBOARDING_BODY },
      env,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
    expect(await memberRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-029: 偽物の Cookie・署名の違う Cookie・期限切れのセッション", () => {
  it("偽物の Cookie は 401", async () => {
    await signIn(env, MEMBER);

    const response = await apiRequest(env, "/api/me", {
      cookie: "__Secure-fisherman.session_token=not-a-real-token.not-a-real-signature",
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
  });

  it("署名の違う Cookie（本物のトークンに別の署名）は 401", async () => {
    const { cookie } = await signIn(env, MEMBER);
    const value = decodeURIComponent(sessionCookieValue(cookie));
    const token = value.slice(0, value.lastIndexOf("."));
    const forged = `__Secure-fisherman.session_token=${encodeURIComponent(`${token}.${"A".repeat(43)}=`)}`;

    const response = await apiRequest(env, "/api/me", { cookie: forged });

    expect(token).not.toBe("");
    expect(response.status).toBe(401);
  });

  it("expires_at が過去のセッションは 401", async () => {
    const { cookie } = await signIn(env, MEMBER);
    await env.DB.prepare("UPDATE session SET expires_at = ?")
      .bind(Date.now() - 60_000)
      .run();

    const response = await apiRequest(env, "/api/me", { cookie });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
  });
});

describe("UT-AU-030: 許可から外した人・確認済みでなくなった人の、残っているセッション", () => {
  it("許可アドレスから外した env では、次のリクエストから 401", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    const removedEnv: Env = { ...env, ALLOWED_EMAILS: "admin@example.com" };

    const before = await apiRequest(env, "/api/me", { cookie });
    const after = await apiRequest(removedEnv, "/api/me", { cookie });

    expect(before.status).toBe(200);
    expect(after.status).toBe(401);
    expect(await after.json()).toEqual({ status: "error", code: "unauthorized" });
    // 行は消さない（§3.3）
    expect(await countRows("session")).toBe(1);
  });

  it("user の email_verified が false なら 401", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    await env.DB.prepare("UPDATE user SET email_verified = 0").run();

    const response = await apiRequest(env, "/api/me", { cookie });

    expect(response.status).toBe(401);
  });
});

describe("UT-AU-031: ログインした状態の書き込みの Origin", () => {
  it.each([
    ["Origin なし", undefined],
    ["自分の名前を前に付けた別のサイト", "https://app.example.test.evil.test"],
    ["末尾の / つき", `${ORIGIN}/`],
    ["http:", ORIGIN.replace("https:", "http:")],
    ["null", "null"],
  ])("%s なら 403 forbidden。保存されない", async (_label, origin) => {
    const { cookie } = await signIn(env, MEMBER);
    const headers: Record<string, string> = { "Content-Type": "application/json", Cookie: cookie };
    if (origin !== undefined) {
      headers.Origin = origin;
    }

    const response = await app.request(
      "/api/me/onboarding",
      { method: "POST", headers, body: ONBOARDING_BODY },
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
    expect(await memberRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-032: ログインした状態の書き込みの Content-Type", () => {
  it.each([
    ["なし", undefined],
    ["text/plain", "text/plain"],
    ["application/x-www-form-urlencoded", "application/x-www-form-urlencoded"],
    ["multipart/form-data", "multipart/form-data; boundary=x"],
    ["application/jsonp", "application/jsonp"],
    ["application/json-patch+json", "application/json-patch+json"],
  ])("%s なら 415 invalid_input。保存されない", async (_label, contentType) => {
    const { cookie } = await signIn(env, MEMBER);
    const headers: Record<string, string> = { Origin: ORIGIN, Cookie: cookie };
    if (contentType !== undefined) {
      headers["Content-Type"] = contentType;
    }

    const response = await app.request(
      "/api/me/onboarding",
      { method: "POST", headers, body: new TextEncoder().encode(ONBOARDING_BODY) },
      env,
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    expect(await memberRow()).toEqual({ display_name: null, terms_accepted_at: null });
  });
});

describe("UT-AU-033: 通る Content-Type", () => {
  it.each([
    "application/json",
    "application/json; charset=utf-8",
    "Application/JSON",
    " application/json ;charset=UTF-8",
  ])("%j なら通り、同意が保存される", async (contentType) => {
    const { cookie } = await signIn(env, MEMBER);

    const response = await apiRequest(env, "/api/me/onboarding", {
      method: "POST",
      cookie,
      headers: { "Content-Type": contentType },
      body: ONBOARDING_BODY,
    });

    expect(response.status).toBe(200);
    expect((await memberRow())?.display_name).toBe("太郎");
  });
});

describe("UT-AU-034: 本文のない DELETE も書き込みの確認の対象", () => {
  it("Content-Type なしの DELETE /api/does-not-exist は 415", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);

    const response = await app.request(
      "/api/does-not-exist",
      { method: "DELETE", headers: { Origin: ORIGIN, Cookie: cookie } },
      env,
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
  });

  it("JSON つきの DELETE /api/does-not-exist は 404", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);

    const response = await apiRequest(env, "/api/does-not-exist", {
      method: "DELETE",
      cookie,
      body: "{}",
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", code: "not_found" });
  });
});

describe("UT-AU-035: Cache-Control: no-store（/api/auth/* 以外）", () => {
  it("200・401・403・404・413・415・500 の応答", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const brokenEnv: Env = { ...env, DB: failingDb(env.DB, (sql) => sql.includes('"session"')) };
    const responses = [
      await apiRequest(env, "/api/health", { cookie }),
      await apiRequest(env, "/api/health"),
      await apiRequest(env, "/api/me/onboarding", {
        method: "POST",
        cookie,
        headers: { Origin: "https://app.example.evil.test" },
        body: "{}",
      }),
      await apiRequest(env, "/api/does-not-exist", { cookie }),
      await apiRequest(env, "/api/me/onboarding", {
        method: "POST",
        cookie,
        body: "x".repeat(MAX_REQUEST_BODY_BYTES + 1),
      }),
      await apiRequest(env, "/api/me/onboarding", {
        method: "POST",
        cookie,
        headers: { "Content-Type": "text/plain" },
        body: "{}",
      }),
      await apiRequest(brokenEnv, "/api/me", { cookie }),
    ];

    expect(responses.map((response) => response.status)).toEqual([
      200, 401, 403, 404, 413, 415, 500,
    ]);
    for (const response of responses) {
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
  });
});

describe("UT-AU-036: 同意前は、/api/me と /api/me/onboarding 以外が 403", () => {
  it.each(["/api/health", "/api/health/db", "/api/does-not-exist"])(
    "GET %s は 403 onboarding_required",
    async (path) => {
      const { cookie } = await signIn(env, MEMBER);

      const response = await apiRequest(env, path, { cookie });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ status: "error", code: "onboarding_required" });
    },
  );
});

describe("UT-AU-060: 本文の大きさの上限（1KB。§4.8）", () => {
  // app.request に文字列の本文を渡すと Content-Length が付かない（読みながら数える側に入る）。
  // §4.8 の 2 つの判定を両方試すため、Content-Length を明示した要求と、ストリームの本文（Content-Length なし）を分けて作る。
  const encoder = new TextEncoder();

  // base に pad を足して、JSON にしたときにちょうど size バイトにする
  function jsonOfSize(base: Record<string, unknown>, size: number): string {
    const padding = "x".repeat(size - encoder.encode(JSON.stringify({ ...base, pad: "" })).length);
    const body = JSON.stringify({ ...base, pad: padding });
    expect(encoder.encode(body).length).toBe(size);
    return body;
  }

  function headersFor(cookie: string | undefined): Record<string, string> {
    const headers: Record<string, string> = { Origin: ORIGIN, "Content-Type": "application/json" };
    if (cookie !== undefined) {
      headers.Cookie = cookie;
    }
    return headers;
  }

  // §4.8 の 1 つ目: Content-Length を見て、本文を読まずに判定する
  function withContentLength(path: string, body: string, cookie?: string): Request {
    const length = String(encoder.encode(body).length);
    const request = new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { ...headersFor(cookie), "Content-Length": length },
      body,
    });
    expect(request.headers.get("Content-Length")).toBe(length);
    return request;
  }

  // §4.8 の 2 つ目: Content-Length がないので、読みながら数える（2 回に分けて流す）
  function streamed(path: string, body: string, cookie?: string): Request {
    const bytes = encoder.encode(body);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, 512));
        controller.enqueue(bytes.subarray(512));
        controller.close();
      },
    });
    const request = new Request(`http://localhost${path}`, {
      method: "POST",
      headers: headersFor(cookie),
      body: stream,
    });
    expect(request.headers.has("Content-Length")).toBe(false);
    expect(request.headers.has("Transfer-Encoding")).toBe(false);
    return request;
  }

  const transports = [
    ["Content-Length を明示", withContentLength],
    ["Content-Length なし（ストリームの本文）", streamed],
  ] as const;

  describe.each(transports)("API-011（%s）", (_label, build) => {
    it("ちょうど 1024 バイトは通る。保存される", async () => {
      const { cookie } = await signIn(env, MEMBER);
      const body = jsonOfSize({ acceptTerms: true, displayName: "太郎" }, MAX_REQUEST_BODY_BYTES);

      const response = await app.request(build("/api/me/onboarding", body, cookie), undefined, env);

      expect(response.status).toBe(200);
      expect((await memberRow())?.display_name).toBe("太郎");
    });

    it("1025 バイトは 413 invalid_input。保存されない", async () => {
      const { cookie } = await signIn(env, MEMBER);
      const body = jsonOfSize(
        { acceptTerms: true, displayName: "太郎" },
        MAX_REQUEST_BODY_BYTES + 1,
      );

      const response = await app.request(build("/api/me/onboarding", body, cookie), undefined, env);

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await memberRow()).toEqual({ display_name: null, terms_accepted_at: null });
    });
  });

  describe.each(transports)("API-001（%s）", (_label, build) => {
    it("ちょうど 1024 バイトは通る。verification が 1 行増える", async () => {
      const body = jsonOfSize({ provider: "google" }, MAX_REQUEST_BODY_BYTES);

      const response = await app.request(build("/api/auth/sign-in/social", body), undefined, env);

      expect(response.status).toBe(200);
      expect(await countRows("verification")).toBe(1);
    });

    it("1025 バイトは 413 invalid_input。verification が増えない", async () => {
      const body = jsonOfSize({ provider: "google" }, MAX_REQUEST_BODY_BYTES + 1);

      const response = await app.request(build("/api/auth/sign-in/social", body), undefined, env);

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await countRows("verification")).toBe(0);
    });
  });

  describe.each(transports)("API-003（%s）", (_label, build) => {
    it("ちょうど 1024 バイトは通る。session が消える", async () => {
      const { cookie } = await signIn(env, MEMBER);
      const body = jsonOfSize({}, MAX_REQUEST_BODY_BYTES);

      const response = await app.request(build("/api/auth/sign-out", body, cookie), undefined, env);

      expect(response.status).toBe(200);
      expect(await countRows("session")).toBe(0);
    });

    it("1025 バイトは 413 invalid_input。session が残る", async () => {
      const { cookie } = await signIn(env, MEMBER);
      const body = jsonOfSize({}, MAX_REQUEST_BODY_BYTES + 1);

      const response = await app.request(build("/api/auth/sign-out", body, cookie), undefined, env);

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
      expect(await countRows("session")).toBe(1);
    });
  });

  it("ログインなしなら、大きい本文でも 401（① ② が先）", async () => {
    const body = jsonOfSize({ acceptTerms: true, displayName: "太郎" }, MAX_REQUEST_BODY_BYTES + 1);

    const response = await app.request(
      withContentLength("/api/me/onboarding", body),
      undefined,
      env,
    );

    expect(response.status).toBe(401);
  });
});

describe("UT-AU-059: 受け止めていない例外（app.onError）", () => {
  it("session を読む SQL が失敗すると 500 internal。例外の文とメールアドレスをログにも本文にも出さない", async () => {
    const { cookie } = await signInOnboarded(env, MEMBER);
    const detail = `failingDb: session query failed for ${MEMBER}`;
    const brokenEnv: Env = {
      ...env,
      DB: failingDb(env.DB, (sql) => sql.includes('"session"'), detail),
    };
    const usersBefore = await env.DB.prepare("SELECT * FROM user").all();
    const sessionsBefore = await env.DB.prepare("SELECT * FROM session").all();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const response = await apiRequest(brokenEnv, "/api/me", { cookie });

    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ status: "error", code: "internal" });
    expect(text).not.toContain("failingDb");
    expect(consoleError.mock.calls.filter((args) => args[0] === "unexpected error")).toEqual([
      ["unexpected error"],
    ]);
    // Better Auth が中で記録した分（authLogger がメールを <email> にした文）は可。置き換える前の文とメールはない
    for (const args of consoleError.mock.calls) {
      const logged = args
        .map((arg) => (arg instanceof Error ? `${arg.message} ${arg.stack ?? ""}` : String(arg)))
        .join(" ");
      expect(logged).not.toContain(detail);
      expect(logged).not.toContain(MEMBER);
    }
    expect((await env.DB.prepare("SELECT * FROM user").all()).results).toEqual(usersBefore.results);
    expect((await env.DB.prepare("SELECT * FROM session").all()).results).toEqual(
      sessionsBefore.results,
    );
  });
});
