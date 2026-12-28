import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { catchPost, report, spot, user } from "../worker/db/schema";

// 釣り場・釣果・通報の Worker の UT 用のヘルパー（詳細設計 features.md §2.1 #25。CX-1）。
// 行は D1 に直接入れ、「保存されない」「消えた」は D1 を直接読んで確かめる（§6）。
// F3 で setRateLimit・withAbortTrigger・beforeBatchDb を足す。

export type FeatureTable = "spot" | "catch_post" | "spot_change" | "report" | "rate_limit";

// 本書の 5 つのテーブル（消す順番は、外部キーで参照する側から）
export const FEATURE_TABLES: readonly FeatureTable[] = [
  "report",
  "spot_change",
  "catch_post",
  "rate_limit",
  "spot",
];

// 本書の 5 つのテーブルのどれかを読み書きする SQL か（failingDb の match に使う。UT-FT-014）。
// spot_id などの列の名前には当たらない（_ は単語の文字なので、\b の境目にならない）
export function touchesFeatureTables(sql: string): boolean {
  return /\b(?:spot|catch_post|spot_change|report|rate_limit)\b/u.test(sql);
}

type SpotInsert = typeof spot.$inferInsert;
type CatchInsert = typeof catchPost.$inferInsert;
type ReportInsert = typeof report.$inferInsert;

// 釣り場を 1 行入れて、その id を返す（既定は登録したままの「未確認」の釣り場）
export async function insertSpot(values: Partial<SpotInsert> = {}): Promise<string> {
  const now = new Date();
  const row: SpotInsert = {
    id: crypto.randomUUID(),
    name: "テストの釣り場",
    lat: 10.3157,
    lng: 123.8854,
    createdAt: now,
    updatedAt: now,
    ...values,
  };
  await drizzle(env.DB).insert(spot).values(row);
  return row.id;
}

// 釣果を 1 行入れて、その id を返す
export async function insertCatch(
  values: Pick<CatchInsert, "spotId" | "userId"> & Partial<CatchInsert>,
): Promise<string> {
  const now = new Date();
  const row: CatchInsert = {
    id: crypto.randomUUID(),
    caughtOn: "2026-12-28",
    createdAt: now,
    updatedAt: now,
    ...values,
  };
  await drizzle(env.DB).insert(catchPost).values(row);
  return row.id;
}

// 通報を 1 行入れて、その id を返す
export async function insertReport(
  values: Pick<ReportInsert, "targetType" | "targetId" | "spotId"> & Partial<ReportInsert>,
): Promise<string> {
  const row: ReportInsert = {
    id: crypto.randomUUID(),
    reason: "other",
    createdAt: new Date(),
    ...values,
  };
  await drizzle(env.DB).insert(report).values(row);
  return row.id;
}

// テーブルの行数（D1 を直接数える）
export async function countFeatureRows(table: FeatureTable): Promise<number> {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).first<{ n: number }>();
  return row?.n ?? 0;
}

// 本書の 5 つのテーブルの全部の行（「行が変わらない」の確かめに使う）
export async function featureRowsSnapshot(): Promise<Record<FeatureTable, unknown[]>> {
  const entries = await Promise.all(
    FEATURE_TABLES.map(async (table) => {
      const { results } = await env.DB.prepare(`SELECT * FROM "${table}" ORDER BY rowid`).all();
      return [table, results] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<FeatureTable, unknown[]>;
}

// 本書のテーブルを空にする（各テストの前に、resetAuthTables より先に呼ぶ）
export async function resetFeatureTables(): Promise<void> {
  await env.DB.batch(FEATURE_TABLES.map((table) => env.DB.prepare(`DELETE FROM "${table}"`)));
}

// 行を入れるためだけの利用者を、ログインせずに D1 に直接入れて、その id を返す（同意済み）。
// signIn は Google の sub が既定で同じなので、2 人目を signIn すると 1 人目のアカウントになる。2 人目はこれで入れる
export async function insertUser(email: string, displayName = "テスト"): Promise<string> {
  const now = new Date();
  const id = crypto.randomUUID();
  await drizzle(env.DB).insert(user).values({
    id,
    email,
    emailVerified: true,
    displayName,
    termsAcceptedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  return id;
}

// メールアドレスから user.id を読む（行を入れるときの外部キーに使う）
export async function userIdOf(email: string): Promise<string> {
  const row = await env.DB.prepare("SELECT id FROM user WHERE email = ?")
    .bind(email)
    .first<{ id: string }>();
  if (row === null) {
    throw new Error("user not found");
  }
  return row.id;
}
