import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  FeeStatus,
  FishingStatus,
  InfoSource,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  SpotChangeRecordField,
} from "../../shared/domain";

// 雛形用の最小テーブル。アプリ全体の設定値（キーと値）を入れる。
export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// ログイン（Better Auth）のテーブル。詳細設計 docs/design/detailed/auth.md §2.4。
// - 列名は D1 では snake_case、プロパティ名は Better Auth が読む camelCase
// - 日時は UNIX 時刻のミリ秒（timestamp_ms）
// - 「常に空」と書いた列は、保存の直前にフックで空にする（NFR-005。PR-3）

// 利用者。保存する個人情報はメールアドレスと表示名だけ。
export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    // Better Auth の必須の列。常に空文字
    name: text("name").notNull().default(""),
    email: text("email").notNull(),
    emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
    // 常に空
    image: text("image"),
    // 同意前は空
    displayName: text("display_name"),
    termsAcceptedAt: integer("terms_accepted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("user_email_unique").on(t.email)],
);

// セッション。token が Cookie のセッション ID。
export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    // 常に空
    ipAddress: text("ip_address"),
    // 常に空
    userAgent: text("user_agent"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("session_token_unique").on(t.token),
    index("session_user_id_idx").on(t.userId),
  ],
);

// Google のアカウントとの紐付け。トークンなどの列は常に空。
export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    uniqueIndex("account_provider_account_unique").on(t.providerId, t.accountId),
    index("account_user_id_idx").on(t.userId),
  ],
);

// ログインの途中の一時的な値（state・PKCE）。期限切れの行は定時の処理で消す（§2.5）。
// expires_at には索引を付けない（API-001 のたびに索引の書き込みが増えるため）。
export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// 釣り場・釣果・変更履歴・通報・回数のテーブル。詳細設計 docs/design/detailed/features.md §2.2。
// - 値の一覧（料金など）の正しさは API で確かめ、CHECK 制約は付けない
// - 入力したメンバーなどの列は ON DELETE SET NULL（U-02。退会したメンバーと出す）、
//   釣果と回数は ON DELETE CASCADE（基本設計 §6.6 で消すもの）
// - 「確認日」「釣った日」は YYYY-MM-DD の文字

// 釣り場。名前と位置は登録のあと変えない（U-04）。料金・釣りの可否は同じ形の 2 組
export const spot = sqliteTable("spot", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // 小数 6 桁に丸めた値
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  feeStatus: text("fee_status").$type<FeeStatus>().notNull().default("unknown"),
  feeNote: text("fee_note"),
  feeSource: text("fee_source").$type<InfoSource>(),
  feeSourceNote: text("fee_source_note"),
  // SNS の投稿の URL（正規化した形）
  feeSourceUrl: text("fee_source_url"),
  feeCheckedOn: text("fee_checked_on"),
  feeUpdatedBy: text("fee_updated_by").references(() => user.id, { onDelete: "set null" }),
  fishingStatus: text("fishing_status").$type<FishingStatus>().notNull().default("unknown"),
  fishingNote: text("fishing_note"),
  fishingSource: text("fishing_source").$type<InfoSource>(),
  fishingSourceNote: text("fishing_source_note"),
  fishingSourceUrl: text("fishing_source_url"),
  fishingCheckedOn: text("fishing_checked_on"),
  fishingUpdatedBy: text("fishing_updated_by").references(() => user.id, {
    onDelete: "set null",
  }),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  // 情報の更新の日時。API-033 の version（§3.2）。非表示・解除では変えない
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  // 表示中は空
  hiddenAt: integer("hidden_at", { mode: "timestamp_ms" }),
  hiddenBy: text("hidden_by").references(() => user.id, { onDelete: "set null" }),
});

// 釣果。位置は持たない（釣り場の位置。FR-010・NFR-005）
export const catchPost = sqliteTable(
  "catch_post",
  {
    id: text("id").primaryKey(),
    // 釣り場は消さないので ON DELETE は付けない
    spotId: text("spot_id")
      .notNull()
      .references(() => spot.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    caughtOn: text("caught_on").notNull(),
    species: text("species"),
    sizeText: text("size_text"),
    count: integer("count"),
    body: text("body"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    // 編集（FR-012）のための列。本書の範囲では created_at と同じ値
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    hiddenAt: integer("hidden_at", { mode: "timestamp_ms" }),
    hiddenBy: text("hidden_by").references(() => user.id, { onDelete: "set null" }),
  },
  (t) => [
    // タイムライン（新しい順、同じ時刻は id で並べる）
    index("catch_post_created_idx").on(t.createdAt, t.id),
    // 釣り場ごとの釣果
    index("catch_post_spot_created_idx").on(t.spotId, t.createdAt, t.id),
    // 退会の削除（FR-006）と ON DELETE CASCADE の探索
    index("catch_post_user_idx").on(t.userId),
  ],
);

// 釣り場の変更履歴。1 回の保存の行は、同じ note・changed_at
export const spotChange = sqliteTable(
  "spot_change",
  {
    id: text("id").primaryKey(),
    spotId: text("spot_id")
      .notNull()
      .references(() => spot.id),
    field: text("field").$type<SpotChangeRecordField>().notNull(),
    // 保存した形の文字。空は NULL。created の行は old_value が空、new_value が名前
    oldValue: text("old_value"),
    newValue: text("new_value"),
    note: text("note"),
    changedBy: text("changed_by").references(() => user.id, { onDelete: "set null" }),
    changedAt: integer("changed_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("spot_change_spot_changed_idx").on(t.spotId, t.changedAt, t.id)],
);

// 通報。target_id は釣果か釣り場を指すので外部キーを付けない（基本設計 §5.2）。釣果が消されても行は残す
export const report = sqliteTable(
  "report",
  {
    id: text("id").primaryKey(),
    targetType: text("target_type").$type<ReportTargetType>().notNull(),
    targetId: text("target_id").notNull(),
    // 釣果への通報は、その釣果の釣り場
    spotId: text("spot_id")
      .notNull()
      .references(() => spot.id),
    reason: text("reason").$type<ReportReason>().notNull(),
    memo: text("memo"),
    // 本書の範囲では常に open（変えるのは FR-031）
    status: text("status").$type<ReportStatus>().notNull().default("open"),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    // FR-031 のための列。本書の範囲では常に空
    handledAt: integer("handled_at", { mode: "timestamp_ms" }),
    handledBy: text("handled_by").references(() => user.id, { onDelete: "set null" }),
  },
  // 運営者の一覧（新しい順）。status・spot_id の索引は、使う API と同じ PR で足す（§10.2 P-F01）
  (t) => [index("report_created_idx").on(t.createdAt, t.id)],
);

// 回数（基本設計 §5.1・§5.2 の形）。本書では変更履歴の行数の上限（U-12。action = spot_change_rows）だけに使う
export const rateLimit = sqliteTable(
  "rate_limit",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    // フィリピン時間の日付 YYYY-MM-DD
    day: text("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.action, t.day] })],
);
