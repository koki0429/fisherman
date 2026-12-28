// Worker のバインディングの型（wrangler.jsonc と合わせる）
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    // ログイン（Better Auth）の設定。詳細設計 docs/design/detailed/auth.md §2.1 #3
    // vars（wrangler.jsonc に書く値）
    BETTER_AUTH_URL: string;
    GOOGLE_CLIENT_ID: string;
    // シークレット（Cloudflare のシークレットと .dev.vars。リポジトリに値を書かない）
    BETTER_AUTH_SECRET: string;
    GOOGLE_CLIENT_SECRET: string;
    // 許可アドレス・運営者のアドレス（コンマ区切り）。未設定のことがあるため undefined も受ける。
    // 未設定ならだれも許可しない（worker/auth/allowlist.ts を通して読む）
    ALLOWED_EMAILS: string | undefined;
    ADMIN_EMAILS: string | undefined;
  }
}

type Env = Cloudflare.Env;
