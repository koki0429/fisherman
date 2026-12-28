import { defineMiddleware } from "hono/handler";
import { isAdminEmail } from "../auth/allowlist";
import { errorResponse } from "../errors";
import type { AppEnv } from "./session";

// ⑤ 運営者か（詳細設計 features.md §2.1 #20・§2.3。FR-032・NFR-002 (3)）。
// app.ts で /api/admin/* の最初に付ける。運営者でなければ 403 forbidden で、D1 は読まない。
// 知らないパスも、運営者以外には 403（運営者の API があることを区別して見せない）。
export const requireAdmin = defineMiddleware<AppEnv>(async (c, next) => {
  if (!isAdminEmail(c.env, c.var.member.email)) {
    return errorResponse(c, 403, "forbidden");
  }
  await next();
});
