import { describe, expect, it } from "vitest";
import {
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MAX_BYTES,
  type DisplayNameResult,
  validateDisplayName,
} from "./display-name";

// 表示名の規則の UT（詳細設計 auth.md §4.3・§6.2）
const FAMILY = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";

function ok(value: string): DisplayNameResult {
  return { ok: true, value };
}

function ng(
  reason: "required" | "invalid_char" | "too_long" | "too_many_bytes",
): DisplayNameResult {
  return { ok: false, reason };
}

describe("表示名の上限の値", () => {
  it("20 文字・60 バイト（文字数の 3 倍）", () => {
    expect(DISPLAY_NAME_MAX).toBe(20);
    expect(DISPLAY_NAME_MAX_BYTES).toBe(60);
  });
});

describe("UT-AU-102: 文字数・バイト数・文字列でない値（UT-AU-040 と同じ値の表）", () => {
  it.each<[string, unknown, DisplayNameResult]>([
    ["空文字", "", ng("required")],
    ["全角と半角の空白だけ", "\u3000 ", ng("required")],
    ["1 文字", "a", ok("a")],
    ["半角 20 文字", "a".repeat(20), ok("a".repeat(20))],
    ["半角 21 文字", "a".repeat(21), ng("too_long")],
    ["日本語 20 文字（60 バイト）", "釣".repeat(20), ok("釣".repeat(20))],
    ["絵文字の家族 3 個（54 バイト）", FAMILY.repeat(3), ok(FAMILY.repeat(3))],
    ["絵文字の家族 4 個（72 バイト）", FAMILY.repeat(4), ng("too_many_bytes")],
    ["JSON の数値 123", 123, ng("required")],
    ["null", null, ng("required")],
    ["ない（undefined）", undefined, ng("required")],
    ["オブジェクト", { name: "太郎" }, ng("required")],
    ["前後の空白は取る", " 太郎　", ok("太郎")],
  ])("%s", (_label, input, expected) => {
    expect(validateDisplayName(input)).toEqual(expected);
  });
});

describe("UT-AU-121: 使えない文字（UT-AU-055 と同じ値の表）", () => {
  it.each([
    ["NUL", "太\u0000郎"],
    ["途中の改行", "太\n郎"],
    ["途中のタブ", "太\t郎"],
    ["DEL（U+007F）", "a\u007Fb"],
    ["U+009F", "a\u009Fb"],
    ["U+202E（右から左の上書き）", "\u202Eabc"],
    ["U+202A", "a\u202Ab"],
    ["U+2066", "a\u2066b"],
    ["U+2069", "a\u2069b"],
    ["U+200E", "a\u200Eb"],
    ["U+200F", "a\u200Fb"],
    ["U+061C（ALM）", "a\u061Cb"],
    ["対になっていないサロゲート（上位だけ）", "太\uD83D郎"],
    ["対になっていないサロゲート（下位だけ）", "太\uDC68郎"],
    ["対になっていないサロゲートだけ", "\uD800"],
    ["上位と下位の順が逆", "a\uDC68\uD83Db"],
  ])("%s は invalid_char", (_label, input) => {
    expect(validateDisplayName(input)).toEqual(ng("invalid_char"));
  });

  it.each([
    ["U+2029（範囲の外）", "a\u2029b", "a\u2029b"],
    ["U+2065（範囲の外）", "a\u2065b", "a\u2065b"],
    ["前後だけの改行は trim() で取れる", " 太郎\n", "太郎"],
    ["ZWJ を含む絵文字の家族", FAMILY, FAMILY],
    ["対になったサロゲート（絵文字 1 文字）", "\u{1F3A3}", "\u{1F3A3}"],
    ["幅のない文字を含むが、見える文字もある", "太\u200B郎", "太\u200B郎"],
    ["異体字セレクター付きの絵文字（❤️ U+2764 U+FE0F）", "\u2764\uFE0F", "\u2764\uFE0F"],
    ["異体字セレクター付きの漢字（葛 + U+E0100）", "葛\u{E0100}", "葛\u{E0100}"],
  ])("%s は使える", (_label, input, value) => {
    expect(validateDisplayName(input)).toEqual(ok(value));
  });

  it.each([
    ["ZWJ だけ", "\u200D"],
    ["U+200B（幅のない空白）だけ", "\u200B\u200B"],
    ["U+200C・U+2060・U+FEFF だけ", "\u200C\u2060\uFEFF"],
    ["空白と ZWJ と U+200B だけ", " \u200D\u3000\u200B "],
    ["異体字セレクターだけ", "\uFE0F"],
    ["ハングルの埋め字だけ", "\u3164"],
  ])("見た目が空（%s）は required", (_label, input) => {
    expect(validateDisplayName(input)).toEqual(ng("required"));
  });

  // 向きを変える記号は幅のない文字（Default_Ignorable_Code_Point）でもあるので、それだけの名前は
  // 見た目が空の判定が先に当たる（auth.md §4.3 の注）
  it("向きを変える記号だけ（U+202E だけ）は、見た目が空の判定が先に当たって required", () => {
    expect(validateDisplayName("\u202E")).toEqual(ng("required"));
  });

  it("使えない文字があり 21 文字を超えていても、invalid_char が先", () => {
    expect(validateDisplayName(`\u202E${"a".repeat(25)}`)).toEqual(ng("invalid_char"));
  });
});
