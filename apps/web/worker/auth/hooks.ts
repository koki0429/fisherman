import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { user } from "../db/schema";
import { isAllowedEmail, type EmailListEnv } from "./allowlist";

// Better Auth のデータベースのフック（databaseHooks）の中身（詳細設計 auth.md §2.1 #5・§2.3）。
// - 保存の直前に、保存しない項目（本名・画像・OAuth のトークン・IP アドレス・ブラウザの情報）を空にする（NFR-005）
// - 利用者・セッションを作る直前に、許可アドレスで止める（FR-002・FR-003）
// 型は使う項目だけを書く。Better Auth（1.7.32）のフックの引数の型（optional の項目は undefined も取りうる）を
// そのまま受けられる形にしてあり、worker/auth/config.ts で databaseHooks に渡して型を確かめる。
// 空にする関数は、data に入っている項目だけを空にし、ない項目は足さない（更新のときに余計な列を書かないため）。

// フックの戻り値。{ data } は保存する値、false は保存を止める（Better Auth の戻り値の型の一部）。
export type HookResult<T> = { data: T } | false;

export interface UserData {
  [key: string]: unknown;
  name?: string | undefined;
  image?: string | null | undefined;
}

export interface UserCreateData extends UserData {
  email: string;
  emailVerified?: boolean | undefined;
}

export interface AccountData {
  [key: string]: unknown;
  accessToken?: string | null | undefined;
  refreshToken?: string | null | undefined;
  idToken?: string | null | undefined;
  accessTokenExpiresAt?: Date | null | undefined;
  refreshTokenExpiresAt?: Date | null | undefined;
  scope?: string | null | undefined;
  password?: string | null | undefined;
}

export interface SessionData {
  [key: string]: unknown;
  ipAddress?: string | null | undefined;
  userAgent?: string | null | undefined;
}

export interface SessionCreateData extends SessionData {
  userId: string;
}

const ACCOUNT_SECRET_KEYS = [
  "accessToken",
  "refreshToken",
  "idToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
  "scope",
  "password",
] as const;

// 本名は空文字（name は Better Auth の必須の列）、画像は null にする。
export function stripUserProfile<T extends UserData>(data: T): T {
  const result = { ...data };
  if ("name" in result) {
    result.name = "";
  }
  if ("image" in result) {
    result.image = null;
  }
  return result;
}

// トークン 3 種・有効期限 2 種・scope・password を null にする。accountId・providerId・userId はそのまま。
export function stripAccountTokens<T extends AccountData>(data: T): T {
  const result = { ...data };
  for (const key of ACCOUNT_SECRET_KEYS) {
    if (key in result) {
      result[key] = null;
    }
  }
  return result;
}

// IP アドレスとブラウザの情報を null にする（期限の延長のときも空のまま）。
export function stripSessionClient<T extends SessionData>(data: T): T {
  const result = { ...data };
  if ("ipAddress" in result) {
    result.ipAddress = null;
  }
  if ("userAgent" in result) {
    result.userAgent = null;
  }
  return result;
}

export function createDatabaseHooks(env: EmailListEnv, db: DrizzleD1Database) {
  return {
    user: {
      create: {
        // 確認済みで、許可アドレスにあるときだけ作る。止めると account・session も作られない。
        before: (data: UserCreateData): Promise<HookResult<UserCreateData>> => {
          if (data.emailVerified !== true || !isAllowedEmail(env, data.email)) {
            return Promise.resolve(false);
          }
          return Promise.resolve({ data: stripUserProfile(data) });
        },
      },
      update: {
        // 止めない（許可されたメンバーの通常の更新まで失敗させないため）。
        before: (data: UserData): Promise<HookResult<UserData>> =>
          Promise.resolve({ data: stripUserProfile(data) }),
      },
    },
    account: {
      create: {
        // 止めない（利用者を作る前に許可アドレスで止めているため）。
        before: (data: AccountData): Promise<HookResult<AccountData>> =>
          Promise.resolve({ data: stripAccountTokens(data) }),
      },
      update: {
        before: (data: AccountData): Promise<HookResult<AccountData>> =>
          Promise.resolve({ data: stripAccountTokens(data) }),
      },
    },
    session: {
      create: {
        // 利用者を D1 から 1 回読み（email・email_verified の 2 列）、確認済みで許可アドレスにあるときだけ作る。
        // 許可から外した人の 2 回目のログインは、ここで止まる。
        before: async (data: SessionCreateData): Promise<HookResult<SessionCreateData>> => {
          const stripped = stripSessionClient(data);
          const owner = await db
            .select({ email: user.email, emailVerified: user.emailVerified })
            .from(user)
            .where(eq(user.id, data.userId))
            .get();
          if (!owner?.emailVerified || !isAllowedEmail(env, owner.email)) {
            return false;
          }
          return { data: stripped };
        },
      },
      update: {
        before: (data: SessionData): Promise<HookResult<SessionData>> =>
          Promise.resolve({ data: stripSessionClient(data) }),
      },
    },
  };
}
