import { sqliteTable, text } from "drizzle-orm/sqlite-core";

// 雛形用の最小テーブル。アプリ全体の設定値（キーと値）を入れる。
export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
