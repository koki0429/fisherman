import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "./app";

describe("GET /api/health", () => {
  it("returns status ok", async () => {
    const response = await app.request("/api/health", {}, env);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("GET /api/health/db", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 0 rows on an empty, migrated database", async () => {
    const response = await app.request("/api/health/db", {}, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", appMetaRows: 0 });
  });

  it("counts the rows in app_meta", async () => {
    await env.DB.prepare("INSERT INTO app_meta (key, value) VALUES (?, ?), (?, ?)")
      .bind("schema", "1", "region", "cebu")
      .run();

    const response = await app.request("/api/health/db", {}, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", appMetaRows: 2 });
  });

  it("returns 503 without leaking details when the query fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failure = new Error("D1_ERROR: no such table: app_meta");
    const brokenDb = {
      prepare: () => {
        throw failure;
      },
    } as unknown as D1Database;

    const response = await app.request("/api/health/db", {}, { ...env, DB: brokenDb });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "error", message: "database unavailable" });
    expect(consoleError).toHaveBeenCalledWith("DB health check failed", failure);
  });
});

describe("unknown API routes", () => {
  it("returns a JSON 404", async () => {
    const response = await app.request("/api/does-not-exist", {}, env);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "error", message: "not found" });
  });
});
