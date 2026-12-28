import { type Query, SQL } from "drizzle-orm";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";

// Drizzle で組み立てた文を、D1 の batch に渡す文にする（詳細設計 features.md §2.1 #65・§3.6・要確認 C-F14）。
// drizzle-orm 0.45.4 の db.batch は、db.run(sql`...`) の値つきの文を並べると失敗する（SQLiteRaw に stmt がない）。
// そのため、条件つきの INSERT ... SELECT・UPDATE・数え上げは、D1 の batch（env.DB.batch）に直接並べる。
// 値は分けて渡す（SQL を文字でつながない。基本設計 §7.2）。

const dialect = new SQLiteAsyncDialect();

// sql`...` の文か、toSQL() を持つ Drizzle の問い合わせ（update など）
export function prepareStatement(
  d1: D1Database,
  query: SQL | { toSQL(): Query },
): D1PreparedStatement {
  const { sql, params } = query instanceof SQL ? dialect.sqlToQuery(query) : query.toSQL();
  return d1.prepare(sql).bind(...params);
}
