import { describe, expect, it } from "vitest";
import { validateText, type TextRule } from "./text-field";

// UT-FT-101: 自由入力の文字の規則（詳細設計 features.md §4.2.1）
const REQUIRED_LINE: TextRule = { required: true, max: 5, multiline: false };
const OPTIONAL_LINE: TextRule = { required: false, max: 5, multiline: false };
const OPTIONAL_MULTI: TextRule = { required: false, max: 5, multiline: true };
const REQUIRED_MULTI: TextRule = { required: true, max: 5, multiline: true };

const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}"; // 1 文字・18 バイト

describe("UT-FT-101: validateText 1. 型", () => {
  it.each([
    ["undefined（項目なし）", undefined],
    ["null", null],
  ])("%s は空: 必須なら required、任意なら value: null", (_label, input) => {
    expect(validateText(input, REQUIRED_LINE)).toEqual({ ok: false, reason: "required" });
    expect(validateText(input, OPTIONAL_LINE)).toEqual({ ok: true, value: null });
    expect(validateText(input, OPTIONAL_MULTI)).toEqual({ ok: true, value: null });
  });

  it.each([
    ["数値", 3],
    ["真偽値", true],
    ["配列", ["a"]],
    ["オブジェクト", { a: 1 }],
  ])("%s は必須でも任意でも invalid_type", (_label, input) => {
    expect(validateText(input, REQUIRED_LINE)).toEqual({ ok: false, reason: "invalid_type" });
    expect(validateText(input, OPTIONAL_LINE)).toEqual({ ok: false, reason: "invalid_type" });
  });
});

describe("UT-FT-101: validateText 2〜4. 改行の正規化・前後の空白・見た目が空", () => {
  it("複数行の項目は \\r\\n・\\r を \\n にした値を返す", () => {
    expect(validateText("a\r\nb\rc", OPTIONAL_MULTI)).toEqual({ ok: true, value: "a\nb\nc" });
  });

  it("前後の半角・全角の空白と前後の改行を取る（1 行・複数行とも）", () => {
    expect(validateText(" \u3000abc\u3000 ", OPTIONAL_LINE)).toEqual({ ok: true, value: "abc" });
    expect(validateText("\nabc\n", OPTIONAL_LINE)).toEqual({ ok: true, value: "abc" });
    expect(validateText("\r\n a\nb \r\n", OPTIONAL_MULTI)).toEqual({ ok: true, value: "a\nb" });
  });

  it.each([
    ["空文字", ""],
    ["空白だけ", " \u3000 "],
    ["改行だけ", "\r\n\n"],
    ["ZWJ だけ", "\u200D"],
    ["U+200B だけ", "\u200B"],
    ["空白と幅のない文字", " \u200B\u2060\uFEFF "],
  ])("%s は空: 必須なら required、任意なら value: null", (_label, input) => {
    expect(validateText(input, REQUIRED_LINE)).toEqual({ ok: false, reason: "required" });
    expect(validateText(input, REQUIRED_MULTI)).toEqual({ ok: false, reason: "required" });
    expect(validateText(input, OPTIONAL_LINE)).toEqual({ ok: true, value: null });
    expect(validateText(input, OPTIONAL_MULTI)).toEqual({ ok: true, value: null });
  });

  it("判定のために除いた幅のない文字は、保存する値に残す（絵文字の中の ZWJ）", () => {
    const rule: TextRule = { required: false, max: 10, multiline: false };
    expect(validateText(` ${FAMILY} `, rule)).toEqual({ ok: true, value: FAMILY });
  });
});

describe("UT-FT-101: validateText 5. 使えない文字", () => {
  it.each([
    ["途中の改行 \\n", "a\nb"],
    ["途中の \\r\\n（1 行の項目は正規化しない）", "a\r\nb"],
    ["タブ", "a\tb"],
    ["NUL", "a\u0000b"],
    ["DEL", "a\u007Fb"],
    ["C1 の制御文字", "a\u0085b"],
  ])("1 行の項目: %s は invalid_char", (_label, input) => {
    expect(validateText(input, OPTIONAL_LINE)).toEqual({ ok: false, reason: "invalid_char" });
  });

  it("複数行の項目: 途中の \\n（\\r\\n・\\r から直したものも）は使える", () => {
    expect(validateText("a\nb", OPTIONAL_MULTI)).toEqual({ ok: true, value: "a\nb" });
    expect(validateText("a\r\nb", REQUIRED_MULTI)).toEqual({ ok: true, value: "a\nb" });
  });

  it.each([
    ["タブ", "a\tb"],
    ["垂直タブ", "a\u000Bb"],
    ["改ページ", "a\u000Cb"],
    ["NUL", "a\u0000b"],
    ["U+001F", "a\u001Fb"],
    ["DEL", "a\u007Fb"],
    ["U+009F", "a\u009Fb"],
  ])("複数行の項目: %s は invalid_char", (_label, input) => {
    expect(validateText(input, OPTIONAL_MULTI)).toEqual({ ok: false, reason: "invalid_char" });
  });

  it.each([
    ["U+202A", "\u202A"],
    ["U+202E（右から左の上書き）", "\u202E"],
    ["U+2066", "\u2066"],
    ["U+2069", "\u2069"],
    ["U+200E", "\u200E"],
    ["U+200F", "\u200F"],
    ["U+061C", "\u061C"],
    ["対になっていない上位サロゲート", "\uD800"],
    ["対になっていない下位サロゲート", "\uDC00"],
  ])("1 行・複数行とも: %s は invalid_char", (_label, mark) => {
    expect(validateText(`a${mark}b`, OPTIONAL_LINE)).toEqual({ ok: false, reason: "invalid_char" });
    expect(validateText(`a${mark}b`, OPTIONAL_MULTI)).toEqual({
      ok: false,
      reason: "invalid_char",
    });
  });

  it("使えない文字は文字数より先に判定する", () => {
    expect(validateText("abc\tdef", OPTIONAL_MULTI)).toEqual({
      ok: false,
      reason: "invalid_char",
    });
  });
});

describe("UT-FT-101: validateText 6〜7. 文字数・バイト数（上限 5 文字・15 バイト）", () => {
  it("上限ちょうどの文字数は通り、1 つ超えると too_long", () => {
    expect(validateText("abcde", REQUIRED_LINE)).toEqual({ ok: true, value: "abcde" });
    expect(validateText("abcdef", REQUIRED_LINE)).toEqual({ ok: false, reason: "too_long" });
  });

  it("複数行の項目は改行も 1 文字と数える", () => {
    expect(validateText("ab\ncd", OPTIONAL_MULTI)).toEqual({ ok: true, value: "ab\ncd" });
    expect(validateText("ab\ncde", OPTIONAL_MULTI)).toEqual({ ok: false, reason: "too_long" });
    // \r\n は \n に直してから数える（2 文字ではなく 1 文字）
    expect(validateText("ab\r\ncd", OPTIONAL_MULTI)).toEqual({ ok: true, value: "ab\ncd" });
  });

  it("前後の空白は数えない（trim のあとで数える）", () => {
    expect(validateText("  abcde  ", REQUIRED_LINE)).toEqual({ ok: true, value: "abcde" });
  });

  it("バイト数は文字数の上限の 3 倍まで: 15 バイトは通り、16 バイトは too_many_bytes", () => {
    // 日本語 5 文字 = 15 バイト
    expect(validateText("あいうえお", REQUIRED_LINE)).toEqual({ ok: true, value: "あいうえお" });
    // 絵文字の家族 1 文字 = 18 バイト
    expect(validateText(FAMILY, REQUIRED_LINE)).toEqual({ ok: false, reason: "too_many_bytes" });
    // 1 文字 + 15 バイト = 16 バイト（3 文字は上限の内）
    expect(validateText("aあいうえ", REQUIRED_LINE)).toEqual({ ok: true, value: "aあいうえ" });
    expect(validateText("\u{1F41F}\u{1F41F}\u{1F41F}\u{1F41F}", REQUIRED_LINE)).toEqual({
      ok: false,
      reason: "too_many_bytes",
    });
  });

  it("文字数とバイト数の両方を超えるときは too_long（順番どおり）", () => {
    expect(validateText("あいうえおか", REQUIRED_LINE)).toEqual({ ok: false, reason: "too_long" });
  });
});
