import { countGraphemes, normalizeNewlines, utf8ByteLength } from "../text";
import { isBlankText } from "./fields";

// 自由入力の文字の規則（詳細設計 features.md §2.1 #11・§4.2.1）。画面とサーバーで同じものを使う。
// 表示名（display-name.ts）と同じ考え方で、1 行の項目と複数行の項目を分ける（§10.2 P-F05）。

export interface TextRule {
  // 必須か（任意なら、空は value: null として通す）
  required: boolean;
  // 見た目の文字数の上限。UTF-8 のバイト数の上限は、この 3 倍
  max: number;
  // 複数行の項目か（改行 \n だけを許す）
  multiline: boolean;
}

export type TextError =
  "required" | "invalid_type" | "invalid_char" | "too_long" | "too_many_bytes";

export type TextResult = { ok: true; value: string | null } | { ok: false; reason: TextError };

// 使えない文字（§4.2.1 の 5）。どちらも、文字の向きを変える記号（U+202A〜202E、U+2066〜2069、U+200E・U+200F、U+061C）と、
// 対になっていないサロゲート（Cs）は不可。
// 1 行の項目: 制御文字（Cc。改行・タブを含む）
const INVALID_CHAR_SINGLE_LINE = /[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u;
// 複数行の項目: \n を除く制御文字（タブも不可）。§4.2.1 の [\u0000-\u0009\u000B-\u001F\u007F-\u009F…] と同じ文字の集まりを、
// 「\n でない Cc」と書いた（正規表現に制御文字を直接書かないため。lint の no-control-regex）
const INVALID_CHAR_MULTILINE = /(?!\n)[\p{Cc}\p{Cs}\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]/u;

function emptyResult(rule: TextRule): TextResult {
  return rule.required ? { ok: false, reason: "required" } : { ok: true, value: null };
}

// 確かめる順番は §4.2.1 の表のとおり: 型 → 改行の正規化 → 前後の空白 → 見た目が空 → 使えない文字 → 文字数 → バイト数。
// 保存するのは、改行の正規化と trim() のあとの値（判定のために除いた幅のない文字などは残す）。
export function validateText(input: unknown, rule: TextRule): TextResult {
  if (input === undefined || input === null) {
    return emptyResult(rule);
  }
  if (typeof input !== "string") {
    return { ok: false, reason: "invalid_type" };
  }
  const value = (rule.multiline ? normalizeNewlines(input) : input).trim();
  if (isBlankText(value)) {
    return emptyResult(rule);
  }
  const invalidChar = rule.multiline ? INVALID_CHAR_MULTILINE : INVALID_CHAR_SINGLE_LINE;
  if (invalidChar.test(value)) {
    return { ok: false, reason: "invalid_char" };
  }
  if (countGraphemes(value) > rule.max) {
    return { ok: false, reason: "too_long" };
  }
  if (utf8ByteLength(value) > rule.max * 3) {
    return { ok: false, reason: "too_many_bytes" };
  }
  return { ok: true, value };
}
