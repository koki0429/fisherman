// ID（UUID）の形の判定と作成（詳細設計 features.md §2.1 #6・§4.1）。
// 形の違う ID は D1 を読まずに 404（パスの ID）・400（本文の ID）にする（§2.3）。

// crypto.randomUUID() の小文字の UUID の形
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

// 推測されにくい ID（§2.2）
export function newId(): string {
  return crypto.randomUUID();
}
