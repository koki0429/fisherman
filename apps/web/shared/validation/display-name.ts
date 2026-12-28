import { countGraphemes, utf8ByteLength } from "../text";

// 表示名の規則（詳細設計 auth.md §2.1 #20・§4.3）。画面（SCR-03）とサーバー（API-011）で同じものを使う。

// 見た目の文字数の上限
export const DISPLAY_NAME_MAX = 20;

// UTF-8 のバイト数の上限（文字数の上限の 3 倍）
export const DISPLAY_NAME_MAX_BYTES = DISPLAY_NAME_MAX * 3;

// 使えない文字（2026-12-27 PM の決定）: 制御文字（Cc。途中の改行・タブを含む）と、文字の向きを変える記号
// （U+202A〜202E、U+2066〜2069、U+200E・U+200F、U+061C）。ZWJ（U+200D）は絵文字の組み立てに使うので残す。
// 対になっていないサロゲート（Cs）も不可（2026-12-28 PM の決定）。u フラグの下では、対になったものは 1 つの文字として読まれ、
// 対になっていないものだけが Cs に当たる。
const INVALID_CHAR = /[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u;

// 見た目が空の名前を判定するために取り除く文字（2026-12-28 PM の決定）: 空白（White_Space）と、
// 幅がなく表示されない文字（Default_Ignorable_Code_Point。ZWJ・U+200B・U+2060・U+FEFF・異体字セレクター・ハングルの埋め字など）。
// 取り除くのは判定のときだけ。保存するのは trim() のあとの値（絵文字の中の ZWJ は残る）。
const INVISIBLE_CHARS = /[\p{White_Space}\p{Default_Ignorable_Code_Point}]/gu;

export type DisplayNameError = "required" | "invalid_char" | "too_long" | "too_many_bytes";

export type DisplayNameResult =
  { ok: true; value: string } | { ok: false; reason: DisplayNameError };

// 確かめる順番: 文字列か・見た目が空でないか（required）→ 使えない文字（invalid_char）→ 文字数（too_long）→ バイト数（too_many_bytes）。
// 文字列でない値（JSON の数値・null・項目なしなど）と、空白と幅のない文字だけでできた値は required。value は trim() のあとの値。
export function validateDisplayName(input: unknown): DisplayNameResult {
  if (typeof input !== "string") {
    return { ok: false, reason: "required" };
  }
  const value = input.trim();
  if (value.replace(INVISIBLE_CHARS, "") === "") {
    return { ok: false, reason: "required" };
  }
  if (INVALID_CHAR.test(value)) {
    return { ok: false, reason: "invalid_char" };
  }
  if (countGraphemes(value) > DISPLAY_NAME_MAX) {
    return { ok: false, reason: "too_long" };
  }
  if (utf8ByteLength(value) > DISPLAY_NAME_MAX_BYTES) {
    return { ok: false, reason: "too_many_bytes" };
  }
  return { ok: true, value };
}
