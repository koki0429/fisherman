import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { DbHealthResponse, HealthResponse } from "../shared/api";
import { authRoutes } from "./auth/routes";
import { appMeta } from "./db/schema";
import { noStore } from "./middleware/no-store";

// 登録の順番は詳細設計 auth.md §3.3。PR-3 では noStore と /api/auth だけ（①〜④ は PR-4）。
export const app = new Hono<{ Bindings: Env }>().basePath("/api");

app.use("*", noStore);
app.route("/auth", authRoutes);

app.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));

app.get("/health/db", async (c) => {
  try {
    const db = drizzle(c.env.DB);
    const appMetaRows = await db.$count(appMeta);
    return c.json<DbHealthResponse>({ status: "ok", appMetaRows });
  } catch (error) {
    console.error("DB health check failed", error);
    return c.json<DbHealthResponse>({ status: "error", message: "database unavailable" }, 503);
  }
});

app.notFound((c) => c.json({ status: "error", message: "not found" }, 404));
