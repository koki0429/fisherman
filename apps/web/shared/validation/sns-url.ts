import { utf8ByteLength } from "../text";

// SNS の投稿の URL の条件（詳細設計 features.md §2.1 #13・§4.3。基本設計 §4.4）。画面とサーバーで同じものを使う。

// 許可するホスト。完全に一致するものだけ（evil-facebook.com・facebook.com.example・末尾に点の facebook.com. は通らない）
export const ALLOWED_SNS_HOSTS: readonly string[] = [
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "fb.watch",
  "instagram.com",
  "www.instagram.com",
  "tiktok.com",
  "www.tiktok.com",
  "m.tiktok.com",
  "vt.tiktok.com",
  "vm.tiktok.com",
];

// 正規化した URL（href）の UTF-8 のバイト数の上限
export const SNS_URL_MAX_BYTES = 500;

export type SnsUrlResult = { ok: true; value: string } | { ok: false; reason: "invalid_url" };

const INVALID: SnsUrlResult = { ok: false, reason: "invalid_url" };

// 通れば、URL の標準の規則で読み直した形（href）を返す。保存と表示には、この形を使う。
// 日本語のドメイン（IDN）は xn-- の形のホストになるので、一覧にないかぎり通らない。
// 全角の英字のドメインは、URL の標準の規則で半角の英字に直ってから判定される（要確認 C-F13）。
export function normalizeSnsUrl(input: unknown): SnsUrlResult {
  if (typeof input !== "string") {
    return INVALID;
  }
  const value = input.trim();
  if (!URL.canParse(value)) {
    return INVALID;
  }
  const url = new URL(value);
  if (url.protocol !== "https:") {
    return INVALID;
  }
  if (url.username !== "" || url.password !== "" || url.port !== "") {
    return INVALID;
  }
  if (!ALLOWED_SNS_HOSTS.includes(url.hostname)) {
    return INVALID;
  }
  if (utf8ByteLength(url.href) > SNS_URL_MAX_BYTES) {
    return INVALID;
  }
  return { ok: true, value: url.href };
}
