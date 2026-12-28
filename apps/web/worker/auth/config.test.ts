import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { resetAuthTables, signIn } from "../../test/auth-helpers";
import { getAuth } from "./config";

// UT-AU-051: getAuth の 1 つにまとめる動きと、BETTER_AUTH_URL が http: のときの Cookie（詳細設計 auth.md §6.1）

describe("UT-AU-051: getAuth", () => {
  beforeEach(async () => {
    await resetAuthTables();
  });

  it("同じ env には同じもの、別の env には別のものを返す", () => {
    const first = getAuth(env);
    const second = getAuth(env);
    const other = getAuth({ ...env });

    expect(second).toBe(first);
    expect(other).not.toBe(first);
  });

  it("BETTER_AUTH_URL が http: のとき、Cookie に Secure と __Secure- が付かない", async () => {
    const httpEnv: Env = { ...env, BETTER_AUTH_URL: "http://localhost:5173" };

    const { callback } = await signIn(httpEnv, "member@example.com");

    expect(callback.status).toBe(302);
    const sessionCookie = callback.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("fisherman.session_token="));
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toMatch(/; HttpOnly/u);
    expect(sessionCookie).toMatch(/; SameSite=Lax/u);
    expect(sessionCookie).not.toMatch(/; Secure/u);
    for (const cookie of callback.headers.getSetCookie()) {
      expect(cookie.startsWith("__Secure-")).toBe(false);
    }
  });
});
