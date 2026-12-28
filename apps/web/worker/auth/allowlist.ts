// 許可アドレス・運営者のアドレスの読み取りと判定（詳細設計 auth.md §2.1 #4・§2.3）。
// - 値は Cloudflare のシークレット（ALLOWED_EMAILS・ADMIN_EMAILS。コンマ区切り）。リポジトリに書かない
// - 設定を作るときではなく、判定のたびに env から読む（シークレットを変えたらすぐ反映する。FR-003）
// - 比べ方は normalizeEmail をかけた値どうしの完全な一致
// - 未設定・空なら、だれも許可しない（閉じた側に倒す）

// 判定に使う値だけの型。シークレットは実際には未設定のことがあるため、ない場合も受ける。
export interface EmailListEnv {
  ALLOWED_EMAILS?: string | undefined;
  ADMIN_EMAILS?: string | undefined;
}

// 前後の空白を取り、小文字にする。
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// コンマ区切りの一覧を、正規化したアドレスの配列にする。空の項目は捨てる。
export function parseEmailList(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter((email) => email !== "");
}

export function isAllowedEmail(env: EmailListEnv, email: string): boolean {
  return parseEmailList(env.ALLOWED_EMAILS).includes(normalizeEmail(email));
}

// 運営者は ADMIN_EMAILS と ALLOWED_EMAILS の両方にあるとき（許可アドレスから外せば運営者でもなくなる）。
export function isAdminEmail(env: EmailListEnv, email: string): boolean {
  return (
    isAllowedEmail(env, email) && parseEmailList(env.ADMIN_EMAILS).includes(normalizeEmail(email))
  );
}
