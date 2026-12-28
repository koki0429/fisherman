import { and, eq, type SQL, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { rateLimit } from "../db/schema";

// 変更履歴の行数の上限（詳細設計 features.md §2.1 #62・§3.6。基本設計 U-12 = A）。
// 1 人がフィリピン時間の 1 日に作る spot_change の行の合計を 250 行までにする。
// 判定は batch の各 INSERT・UPDATE の条件として D1 の中で行い（batch の前には読まない）、
// 数え上げは同じ batch の最後に入れる。値はすべて分けて渡す（SQL を文字でつながない。基本設計 §7.2）。

export const SPOT_CHANGE_ROWS_PER_DAY = 250;
export const RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS = "spot_change_rows";

// 今日の数に adding を足すと上限を超えるか（ちょうど上限は超えない）
export function exceedsLimit(current: number, adding: number, limit: number): boolean {
  return current + adding > limit;
}

// batch の各文に付ける上限の条件: 今日の数（行がなければ 0）+ adding ≤ 250
export function withinLimitSql(userId: string, day: string, adding: number): SQL {
  return sql`COALESCE((SELECT "count" FROM "rate_limit" WHERE "user_id" = ${userId} AND "action" = ${RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS} AND "day" = ${day}), 0) + ${adding} <= ${SPOT_CHANGE_ROWS_PER_DAY}`;
}

// batch の最後に入れる数え上げの文（condition が成り立つとき、今日の行に rows を足す。行がなければ作る）。
// SELECT に WHERE があるので、ON CONFLICT を結合の条件と読み違えない（要確認 C-F14）。
// D1 の batch に並べるときは prepareStatement（d1-statement.ts）で文にする
export function countSpotChangeRows(
  userId: string,
  day: string,
  rows: number,
  condition: SQL,
): SQL {
  return sql`INSERT INTO "rate_limit" ("user_id", "action", "day", "count") SELECT ${userId}, ${RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS}, ${day}, ${rows} WHERE ${condition} ON CONFLICT ("user_id", "action", "day") DO UPDATE SET "count" = "rate_limit"."count" + excluded."count"`;
}

// 今日の数（行がなければ 0）。batch の UPDATE が 0 行のときだけ読み、429 か 409 かを決める
export async function readSpotChangeCount(
  db: DrizzleD1Database,
  userId: string,
  day: string,
): Promise<number> {
  const row = await db
    .select({ count: rateLimit.count })
    .from(rateLimit)
    .where(
      and(
        eq(rateLimit.userId, userId),
        eq(rateLimit.action, RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS),
        eq(rateLimit.day, day),
      ),
    )
    .get();
  return row?.count ?? 0;
}
