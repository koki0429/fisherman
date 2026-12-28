import {
  createExecutionContext,
  createScheduledController,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

describe("UT-AU-052: worker entry", () => {
  it("/api の要求を Hono のアプリに渡す（ログインなしの /api/health は 401）", async () => {
    const ctx = createExecutionContext();
    const response = await worker.fetch(new Request("http://example.com/api/health"), env, ctx);
    await waitOnExecutionContext(ctx);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
  });
});

describe("UT-AU-048: scheduled (Cron Trigger)", () => {
  const scheduledTime = new Date("2026-12-28T19:00:00.000Z").getTime();

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM verification").run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("deletes expired verification rows at the scheduled time", async () => {
    await env.DB.prepare(
      "INSERT INTO verification (id, identifier, value, expires_at) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
    )
      .bind(
        "expired",
        "state-a",
        "{}",
        scheduledTime - 1,
        "alive",
        "state-b",
        "{}",
        scheduledTime + 1,
      )
      .run();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const ctx = createExecutionContext();
    await worker.scheduled(
      createScheduledController({ scheduledTime, cron: "0 19 * * *" }),
      env,
      ctx,
    );
    await waitOnExecutionContext(ctx);

    const { results } = await env.DB.prepare("SELECT id FROM verification").all<{ id: string }>();
    expect(results.map((row) => row.id)).toEqual(["alive"]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("does not throw and logs only a fixed message when D1 fails", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const brokenDb = {
      prepare: () => {
        throw new Error("D1_ERROR: secret detail member@example.com");
      },
    } as unknown as D1Database;

    const ctx = createExecutionContext();
    await expect(
      worker.scheduled(
        createScheduledController({ scheduledTime, cron: "0 19 * * *" }),
        { ...env, DB: brokenDb },
        ctx,
      ),
    ).resolves.toBeUndefined();
    await waitOnExecutionContext(ctx);

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith("verification cleanup failed");
  });
});
