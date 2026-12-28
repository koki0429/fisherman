import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { DbHealthResponse, HealthResponse } from "../shared/api";
import { authRoutes } from "./auth/routes";
import { appMeta } from "./db/schema";
import { errorResponse, handleUnexpectedError } from "./errors";
import { limitBody } from "./middleware/body-limit";
import { requireAdmin } from "./middleware/admin";
import { noStore } from "./middleware/no-store";
import { requireOnboarded } from "./middleware/onboarding";
import { type AppEnv, requireMember } from "./middleware/session";
import { checkWriteOrigin } from "./middleware/write-origin";
import { adminRoutes } from "./routes/admin";
import { catchRoutes } from "./routes/catches";
import { meRoutes } from "./routes/me";
import { reportRoutes } from "./routes/reports";
import { spotRoutes } from "./routes/spots";

// 登録の順番は詳細設計 auth.md §3.3。
export const app = new Hono<AppEnv>().basePath("/api");

// 1. すべての応答に Cache-Control: no-store（例外のときの応答にも付く）
app.use("*", noStore);
// 2. /api/auth/*（最後に 404 を返すので、下に落ちない）
app.route("/auth", authRoutes);
// 3. ① セッション → ② 許可アドレス（401）
app.use("*", requireMember);
// 4. ③ 書き込みの元（403・415）→ 本文の大きさ（413）
app.use("*", checkWriteOrigin);
app.use("*", limitBody);
// 5. ④ 同意済みか（403 onboarding_required）
app.use("*", requireOnboarded);

// 6. 各 API。/api/admin/* は最初に ⑤ 運営者か（403 forbidden。features.md §2.3）
app.use("/admin/*", requireAdmin);
app.route("/me", meRoutes);
app.route("/spots", spotRoutes);
// API-020・021・023（features.md §4.6.1〜4.6.3）
app.route("/catches", catchRoutes);
app.route("/reports", reportRoutes);
app.route("/admin", adminRoutes);

// API-090
app.get("/health", (c) => c.json<HealthResponse>({ status: "ok" }));

// API-091
app.get("/health/db", async (c) => {
  try {
    const db = drizzle(c.env.DB);
    const appMetaRows = await db.$count(appMeta);
    return c.json<DbHealthResponse>({ status: "ok", appMetaRows });
  } catch (error) {
    console.error("DB health check failed", error);
    return errorResponse(c, 503, "internal");
  }
});

// 7. ルートがなければ 404
app.notFound((c) => errorResponse(c, 404, "not_found"));
// 8. 受け止めていない例外は 500 internal
app.onError(handleUnexpectedError);
