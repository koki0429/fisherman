import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { checkWriteOrigin, isJsonContentType } from "./write-origin";

// UT-AU-058: write-origin.ts を直接呼ぶ（詳細設計 auth.md §4.1・§7）。
// PR-3 の時点では /api/auth/* の書き込みの 2 本にしか付かないので、GET・HEAD と Content-Type なしの分岐をここで通す。

describe("UT-AU-058: isJsonContentType", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["application/json", true],
    ["application/json; charset=utf-8", true],
    [" Application/JSON ;charset=UTF-8", true],
    ["text/plain", false],
    ["application/jsonp", false],
    ["application/json-patch+json", false],
  ])("%j → %s", (value, expected) => {
    expect(isJsonContentType(value)).toBe(expected);
  });
});

describe("UT-AU-058: checkWriteOrigin", () => {
  // checkWriteOrigin だけを登録したテスト用の小さなアプリ（CX-1）
  const testApp = new Hono<{ Bindings: Env }>();
  testApp.use("*", checkWriteOrigin);
  testApp.all("/target", (c) => c.text("passed"));
  const origin = new URL(env.BETTER_AUTH_URL).origin;

  it.each(["GET", "HEAD"])(
    "%s は Origin・Content-Type がなくても、そのまま次に渡る",
    async (method) => {
      const response = await testApp.request("/target", { method }, env);

      expect(response.status).toBe(200);
    },
  );

  it("POST で Origin: null なら 403 forbidden", async () => {
    const response = await testApp.request(
      "/target",
      {
        method: "POST",
        headers: { Origin: "null", "Content-Type": "application/json" },
        body: "{}",
      },
      env,
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
  });

  it("POST で正しい Origin・Content-Type なしなら 415 invalid_input", async () => {
    const response = await testApp.request(
      "/target",
      { method: "POST", headers: { Origin: origin } },
      env,
    );

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
  });

  it("POST で正しい Origin・application/json なら次に渡る", async () => {
    const response = await testApp.request(
      "/target",
      {
        method: "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        body: "{}",
      },
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("passed");
  });
});
