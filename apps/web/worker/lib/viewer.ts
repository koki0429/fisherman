import { type EmailListEnv, isAdminEmail } from "../auth/allowlist";
import type { Member } from "../middleware/session";

// 非表示のものを見られるか（詳細設計 features.md §2.1 #9・§2.3。FR-032）。
// 運営者だけ true。DB に運営者の印を持たず、毎回 env から判定する（基本設計 §6.2）。
export function canSeeHidden(env: EmailListEnv, member: Member): boolean {
  return isAdminEmail(env, member.email);
}
