import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";
import { AUTH_ERROR_PATH } from "../../shared/auth";
import { account, session, user, verification } from "../db/schema";
import { createDatabaseHooks } from "./hooks";
import { authLogger } from "./log";

// Better Auth の設定（詳細設計 auth.md §2.1 #7・§2.2）。B-xx は §2.2 の表の番号。
// 項目名は better-auth 1.7.32 の型定義と実装で確かめた（C-02）。

const DAY_SECONDS = 60 * 60 * 24;

export function createAuth(env: Env) {
  const db = drizzle(env.DB);
  const appURL = new URL(env.BETTER_AUTH_URL);
  return betterAuth({
    appName: "fisherman",
    // B-01
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    // B-02: 戻り先の URL を自分のサイトに限る
    trustedOrigins: [appURL.origin],
    // B-03
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: { user, session, account, verification },
    }),
    // B-04: ログインの方法は Google だけ
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // B-05: 既定の範囲（email・profile・openid）を外し、openid・email だけにする
        disableDefaultScope: true,
        scope: ["openid", "email"],
        // B-05 の補い: 以前に許可した範囲を引き継ぐ include_granted_scopes を付けない（既定は付ける）
        includeGrantedScopes: false,
        // B-06
        prompt: "select_account",
        // B-07: 本名・画像を使わない。ログインのたびに Google の値で上書きしない。
        // 1.7.32 の型では image に null を返せないため undefined を返す（Google の picture を上書きして消す。
        // 列は NULL になり、フックでも null にする）
        mapProfileToUser: () => ({ name: "", image: undefined }),
        overrideUserInfoOnSignIn: false,
        // §2.6 の補い: ID トークンを直接送るログインの道を、Better Auth の側でも閉じる
        disableIdTokenSignIn: true,
      },
    },
    // B-10: 表示名と同意日。Better Auth の API からは書けない（書くのは API-011 だけ）
    user: {
      additionalFields: {
        displayName: { type: "string", required: false, input: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
      },
    },
    // B-11: 有効期限 7 日、1 日ごとに延長。Cookie に情報を入れる機能は使わない
    session: {
      expiresIn: 7 * DAY_SECONDS,
      updateAge: DAY_SECONDS,
      cookieCache: { enabled: false },
    },
    account: {
      // B-08: 2 回目以降のログインで紐付けのトークンを書き換えない
      updateAccountOnSignIn: false,
      // B-09: 別のログイン方法との自動の紐付けをしない
      accountLinking: { enabled: false },
    },
    // B-12
    databaseHooks: createDatabaseHooks(env, db),
    advanced: {
      // B-13
      ipAddress: { disableIpTracking: true },
      // B-14: https のときだけ Secure（名前に __Secure- が付く）
      useSecureCookies: appURL.protocol === "https:",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      cookiePrefix: "fisherman",
      // B-15: ID は crypto.randomUUID()
      database: { generateId: "uuid" },
    },
    // B-16
    onAPIError: { errorURL: AUTH_ERROR_PATH },
    // B-17
    rateLimit: { enabled: false },
    // B-18
    telemetry: { enabled: false },
    // B-19
    logger: authLogger,
  });
}

export type Auth = ReturnType<typeof createAuth>;

// 同じ env のオブジェクトには同じ設定を返す（作り直しの CPU 時間を減らす）。
const authByEnv = new WeakMap<Env, Auth>();

export function getAuth(env: Env): Auth {
  let auth = authByEnv.get(env);
  if (auth === undefined) {
    auth = createAuth(env);
    authByEnv.set(env, auth);
  }
  return auth;
}
