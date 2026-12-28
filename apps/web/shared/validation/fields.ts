import { isIsoDate } from "../date";

// 入力の規則（shared/validation/）で共通に使う小さな判定（詳細設計 features.md §4.2）。

// 見た目が空かを判定するために取り除く文字: 空白（White_Space）と、幅がなく表示されない文字
// （Default_Ignorable_Code_Point。ZWJ・U+200B など）。表示名（display-name.ts）と同じ考え方（§4.2.1 の 4）。
const INVISIBLE_CHARS = /[\p{White_Space}\p{Default_Ignorable_Code_Point}]/gu;

// 空白と幅のない文字だけでできた文字（空文字を含む）
export function isBlankText(value: string): boolean {
  return value.replace(INVISIBLE_CHARS, "") === "";
}

// 「空」の値: undefined（項目なし）・null・見た目が空の文字（§4.2.3 の「status = unknown のとき」など）
export function isEmptyValue(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === "string" && isBlankText(value));
}

// JSON のオブジェクトの項目を 1 つ読む。オブジェクトでない（null・配列・数値など）ときと、
// 自分の項目でない（プロトタイプの toString など）ときは undefined（項目なしと同じ扱い）
export function readField(input: unknown, name: string): unknown {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return undefined;
  }
  return Object.hasOwn(input, name) ? (input as Record<string, unknown>)[name] : undefined;
}

// JSON のオブジェクトか（null・配列は違う）
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// crypto.randomUUID() の小文字の UUID の形（§4.1。worker/lib/ids.ts の isUuid と同じ形）
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export function isUuidString(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

// 値の一覧（shared/domain.ts）のどれかか
export function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (values as readonly string[]).includes(value);
}

// 規則の確かめの結果。だめなときは、項目の名前ごとの理由（画面は項目の下に出す。サーバーは理由を応答に入れず 400 invalid_input だけ）
export type ValidationResult<V, K extends string, E extends string> =
  { ok: true; value: V } | { ok: false; errors: Partial<Record<K, E>> };

// 項目ごとの理由が 1 つでもあるか
export function hasErrors(errors: Partial<Record<string, string>>): boolean {
  return Object.keys(errors).length > 0;
}

export type DateFieldError = "required" | "invalid_date" | "future_date";

// 確認日・釣った日（§4.2.3・§4.2.4）: 必須で、isIsoDate（YYYY-MM-DD の実在する日）で、フィリピン時間の今日（today）以前。
// YYYY-MM-DD どうしは文字の大小が日付の前後と同じ
export function validateDateField(
  input: unknown,
  today: string,
): { ok: true; value: string } | { ok: false; reason: DateFieldError } {
  if (isEmptyValue(input)) {
    return { ok: false, reason: "required" };
  }
  if (!isIsoDate(input)) {
    return { ok: false, reason: "invalid_date" };
  }
  if (input > today) {
    return { ok: false, reason: "future_date" };
  }
  return { ok: true, value: input };
}
