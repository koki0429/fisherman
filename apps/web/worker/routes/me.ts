import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { MeResponse, OnboardingResponse } from "../../shared/api";
import { validateDisplayName } from "../../shared/validation/display-name";
import { isAdminEmail } from "../auth/allowlist";
import { user } from "../db/schema";
import { errorResponse } from "../errors";
import { isOnboarded } from "../middleware/onboarding";
import type { AppEnv } from "../middleware/session";

// API-010・API-011（詳細設計 auth.md §2.1 #13・§4.2・§4.3）。①〜④ は app.ts のミドルウェアで済んでいる。
export const meRoutes = new Hono<AppEnv>();

// API-010: 自分の情報。セッションの利用者から作るので D1 を読まない。メールアドレス・ID は入れない
meRoutes.get("/", (c) => {
  const member = c.var.member;
  return c.json<MeResponse>({
    status: "ok",
    displayName: member.displayName,
    onboarded: isOnboarded(member),
    isAdmin: isAdminEmail(c.env, member.email),
  });
});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// API-011: 初回の同意と表示名。確かめる順番は §4.3 の表のとおり（本文 → acceptTerms → displayName → 状態）
meRoutes.post("/onboarding", async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return errorResponse(c, 400, "invalid_input");
  }
  if (!isPlainObject(body) || body.acceptTerms !== true) {
    return errorResponse(c, 400, "invalid_input");
  }
  const displayName = validateDisplayName(body.displayName);
  if (!displayName.ok) {
    // reason は応答に入れない（§4.3）
    return errorResponse(c, 400, "invalid_input");
  }
  const now = new Date();
  try {
    // 同意前の本人の行だけ（同時に 2 回送られても 1 回目だけが保存される）
    const result = await drizzle(c.env.DB)
      .update(user)
      .set({ displayName: displayName.value, termsAcceptedAt: now, updatedAt: now })
      .where(and(eq(user.id, c.var.member.id), isNull(user.termsAcceptedAt)))
      .run();
    if (result.meta.changes === 0) {
      return errorResponse(c, 409, "conflict");
    }
  } catch (error) {
    // 決まった文と、エラーの種類（name）だけを出す。Drizzle の例外の文には SQL の値（表示名など）が入りうるため、
    // 文は出さない（§5・HNS-043 (6)）。Object() で包むのは、Error でない値が投げられても name を読めるようにするため
    console.error("me route failed", String(Reflect.get(Object(error), "name")));
    return errorResponse(c, 500, "internal");
  }
  return c.json<OnboardingResponse>({ status: "ok" });
});
