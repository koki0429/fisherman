import { describe, expect, it } from "vitest";
import { countGraphemes, normalizeNewlines, utf8ByteLength } from "./text";

// UT-AU-101: 見た目の文字数と UTF-8 のバイト数（詳細設計 auth.md §6.2）
const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

describe("UT-AU-101: countGraphemes・utf8ByteLength", () => {
  it.each([
    ["空文字", "", 0, 0],
    ["半角 3 文字", "abc", 3, 3],
    ["日本語 2 文字", "釣り", 2, 6],
    ["絵文字の家族（ZWJ でつないだもの）", FAMILY, 1, 18],
    ["か + 結合文字の濁点", "か\u3099", 1, 6],
  ])("%s → %i 文字・%i バイト", (_label, text, graphemes, bytes) => {
    expect(countGraphemes(text)).toBe(graphemes);
    expect(utf8ByteLength(text)).toBe(bytes);
  });
});

// UT-FT-101 の一部: 改行の正規化（詳細設計 features.md §4.2.1 の 2）
describe("UT-FT-101: normalizeNewlines", () => {
  it.each([
    ["\\r\\n", "a\r\nb\r\nc", "a\nb\nc"],
    ["\\r だけ", "a\rb\rc", "a\nb\nc"],
    ["\\n はそのまま", "a\nb", "a\nb"],
    ["\\r\\r\\n（\\r と \\r\\n）", "a\r\r\nb", "a\n\nb"],
    ["改行なし", "abc", "abc"],
  ])("%s", (_label, input, expected) => {
    expect(normalizeNewlines(input)).toBe(expected);
  });
});
