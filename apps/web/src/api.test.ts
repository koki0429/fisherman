import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchHealth } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchHealth", () => {
  it("requests /api/health and returns the parsed body", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: "ok" }));

    await expect(fetchHealth(fetchFn)).resolves.toEqual({ status: "ok" });
    expect(fetchFn).toHaveBeenCalledWith("/api/health");
  });

  it("uses the global fetch by default", async () => {
    const globalFetch = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", globalFetch);

    await expect(fetchHealth()).resolves.toEqual({ status: "ok" });
    expect(globalFetch).toHaveBeenCalledWith("/api/health");
  });

  it("throws with the HTTP status when the response is not ok", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("down", { status: 503 }));

    await expect(fetchHealth(fetchFn)).rejects.toThrow("Health check failed: HTTP 503");
  });
});
