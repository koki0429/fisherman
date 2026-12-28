import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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
