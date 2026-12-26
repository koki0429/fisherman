import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import worker from "./index";

describe("worker entry", () => {
  it("routes /api requests to the Hono app", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("http://example.com/api/health"), env, ctx);
    await waitOnExecutionContext(ctx);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
