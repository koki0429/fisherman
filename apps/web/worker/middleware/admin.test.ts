import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { requireAdmin } from "./admin";
import type { AppEnv } from "./session";

// UT-FT-005: requireAdmin だけを付けた小さなアプリ（詳細設計 features.md §2.3。NFR-002 (3)）。
// app.ts に付けたあとの動き（/api/admin/* の 403・404）は worker/api-matrix.test.ts の UT-FT-015。

function probeFor(email: string) {
  const reached = vi.fn();
  const probe = new Hono<AppEnv>();
  probe.use("*", async (c, next) => {
    c.set("member", { id: "user-1", email, displayName: "テスト", termsAcceptedAt: new Date(0) });
    await next();
  });
  probe.use("*", requireAdmin);
  probe.get("*", (c) => {
    reached();
    return c.json({ status: "ok" });
  });
  return { probe, reached };
}

describe("UT-FT-005: requireAdmin", () => {
  it("運営者は次に進む", async () => {
    const { probe, reached } = probeFor("admin@example.com");

    const response = await probe.request("/admin/reports", undefined, env);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(reached).toHaveBeenCalledTimes(1);
  });

  it("運営者でないメンバーは 403 forbidden で、次に進まない", async () => {
    const { probe, reached } = probeFor("member@example.com");

    const response = await probe.request("/admin/reports", undefined, env);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ status: "error", code: "forbidden" });
    expect(reached).not.toHaveBeenCalled();
  });
});
