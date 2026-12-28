import { lt } from "drizzle-orm";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { verification } from "./db/schema";

// ログインの途中の一時的な値（verification）のうち、期限切れの行を消す（詳細設計 auth.md §2.5）。
// 期限がちょうど今の行は消さない（境界）。
export async function deleteExpiredVerifications(db: DrizzleD1Database, now: Date): Promise<void> {
  await db.delete(verification).where(lt(verification.expiresAt, now));
}

// Cron Trigger（wrangler.jsonc の triggers.crons）から 1 日 1 回呼ばれる。
// 失敗しても例外を外に投げず、決まった文だけをログに出す（行の中身・エラーの本文は出さない）。
export const scheduled: ExportedHandlerScheduledHandler<Env> = async (controller, env) => {
  try {
    await deleteExpiredVerifications(drizzle(env.DB), new Date(controller.scheduledTime));
  } catch {
    console.error("verification cleanup failed");
  }
};
