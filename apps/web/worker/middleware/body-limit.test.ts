import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { limitBody, MAX_REQUEST_BODY_BYTES, maxBodyBytes } from "./body-limit";

// 本文の大きさの上限を API ごとに選ぶ（詳細設計 features.md §2.4。UT-FT-002・003）。
// 既定の 1KB を API-011 などで確かめる UT は worker/app.test.ts の UT-AU-060。

const SPOT_ID = "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f";
const encoder = new TextEncoder();

describe("UT-FT-002: maxBodyBytes", () => {
  it.each([
    ["POST", "/api/catches", 8192],
    ["PATCH", `/api/spots/${SPOT_ID}`, 16384],
    ["PATCH", "/api/spots/not-a-uuid", 16384],
    ["PATCH", "/api/spots/x/y", 1024],
    ["POST", "/api/reports", 4096],
    ["POST", "/api/spots", 1024],
    ["GET", "/api/catches", 1024],
    ["GET", `/api/spots/${SPOT_ID}`, 1024],
    ["PATCH", `/api/admin/spots/${SPOT_ID}/visibility`, 1024],
    ["POST", "/api/me/onboarding", 1024],
    ["POST", "/api/auth/sign-in/social", 1024],
  ])("%s %s → %i", (method, path, expected) => {
    expect(maxBodyBytes(method, path)).toBe(expected);
  });

  it("既定の上限は 1KB のまま", () => {
    expect(MAX_REQUEST_BODY_BYTES).toBe(1024);
  });
});

describe("UT-FT-003: limitBody の境界", () => {
  // limitBody だけを付けた小さなアプリ。通ったら、読んだ本文のバイト数を返す
  const probe = new Hono().basePath("/api");
  probe.use("*", limitBody);
  probe.all("*", async (c) => c.json({ size: encoder.encode(await c.req.text()).length }));

  // 本文を、JSON にしたときにちょうど size バイトにする
  function jsonOfSize(size: number): string {
    const body = JSON.stringify({ pad: "x".repeat(size - encoder.encode('{"pad":""}').length) });
    expect(encoder.encode(body).length).toBe(size);
    return body;
  }

  // Content-Length を見て、本文を読まずに判定する側
  function withContentLength(method: string, path: string, body: string): Request {
    const length = String(encoder.encode(body).length);
    const request = new Request(`http://localhost${path}`, {
      method,
      headers: { "Content-Type": "application/json", "Content-Length": length },
      body,
    });
    expect(request.headers.get("Content-Length")).toBe(length);
    return request;
  }

  // Content-Length がないので、読みながら数える側（2 回に分けて流す）
  function streamed(method: string, path: string, body: string): Request {
    const bytes = encoder.encode(body);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, 512));
        controller.enqueue(bytes.subarray(512));
        controller.close();
      },
    });
    const request = new Request(`http://localhost${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: stream,
    });
    expect(request.headers.has("Content-Length")).toBe(false);
    return request;
  }

  const transports = [
    ["Content-Length を明示", withContentLength],
    ["Content-Length なし（ストリームの本文）", streamed],
  ] as const;

  const limits = [
    ["POST", "/api/catches", 8192],
    ["POST", "/api/reports", 4096],
    ["PATCH", `/api/spots/${SPOT_ID}`, 16384],
    ["POST", "/api/spots", 1024],
  ] as const;

  describe.each(transports)("%s", (_label, build) => {
    it.each(limits)("%s %s: ちょうど %i バイトは通る", async (method, path, size) => {
      const response = await probe.request(build(method, path, jsonOfSize(size)));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ size });
    });

    it.each(limits)("%s %s: %i バイト + 1 は 413 invalid_input", async (method, path, size) => {
      const response = await probe.request(build(method, path, jsonOfSize(size + 1)));

      expect(response.status).toBe(413);
      expect(await response.json()).toEqual({ status: "error", code: "invalid_input" });
    });
  });
});
