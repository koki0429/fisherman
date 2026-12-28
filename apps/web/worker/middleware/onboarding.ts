import { defineMiddleware } from "hono/handler";
import { errorResponse } from "../errors";
import type { AppEnv, Member } from "./session";

// ④ 同意済みか（詳細設計 auth.md §2.1 #12・§3.2。FR-004）。
// 同意前なら、GET /api/me と POST /api/me/onboarding 以外は 403 onboarding_required。

// 同意前でも通す、メソッドとパスの組
const OPEN_BEFORE_ONBOARDING = new Set(["GET /api/me", "POST /api/me/onboarding"]);

// 表示名と同意した日時の両方があれば同意済み（§4.2 の onboarded）
export function isOnboarded(member: Member): boolean {
  return member.displayName !== null && member.termsAcceptedAt !== null;
}

export const requireOnboarded = defineMiddleware<AppEnv>(async (c, next) => {
  if (!isOnboarded(c.var.member) && !OPEN_BEFORE_ONBOARDING.has(`${c.req.method} ${c.req.path}`)) {
    return errorResponse(c, 403, "onboarding_required");
  }
  await next();
});
