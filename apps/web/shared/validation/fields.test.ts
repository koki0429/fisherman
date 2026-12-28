import { describe, expect, it } from "vitest";
import {
  hasErrors,
  isBlankText,
  isEmptyValue,
  isOneOf,
  isPlainObject,
  isUuidString,
  readField,
  validateDateField,
} from "./fields";

// 入力の規則の共通の判定（詳細設計 features.md §4.2。UT-FT-101〜106 の土台）

describe("isBlankText・isEmptyValue", () => {
  it.each(["", " ", "\u3000", "\n\t", "\u200B", "\u200D\uFEFF"])("%j は空", (value) => {
    expect(isBlankText(value)).toBe(true);
    expect(isEmptyValue(value)).toBe(true);
  });

  it("undefined・null は空、文字以外の値と文字のある文字列は空でない", () => {
    expect(isEmptyValue(undefined)).toBe(true);
    expect(isEmptyValue(null)).toBe(true);
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
    expect(isEmptyValue(" a ")).toBe(false);
    expect(isBlankText("a")).toBe(false);
  });
});

describe("readField・isPlainObject", () => {
  it("自分の項目だけを読む", () => {
    expect(readField({ a: 1 }, "a")).toBe(1);
    expect(readField({ a: 1 }, "b")).toBeUndefined();
    // プロトタイプの項目は読まない
    expect(readField({}, "toString")).toBeUndefined();
    expect(readField(JSON.parse('{"__proto__": {"x": 1}}'), "x")).toBeUndefined();
  });

  it.each([
    ["null", null],
    ["配列", ["a"]],
    ["数値", 1],
    ["文字列", "a"],
    ["undefined", undefined],
  ])("オブジェクトでない値（%s）は undefined", (_label, input) => {
    expect(readField(input, "0")).toBeUndefined();
    expect(isPlainObject(input)).toBe(false);
  });

  it("JSON のオブジェクトは isPlainObject", () => {
    expect(isPlainObject({})).toBe(true);
  });
});

describe("isUuidString・isOneOf・hasErrors", () => {
  it("小文字の UUID の形だけ", () => {
    expect(isUuidString("0b6f7a52-3a3e-4f0e-9a43-6d2b7f1c8e90")).toBe(true);
    expect(isUuidString("0B6F7A52-3A3E-4F0E-9A43-6D2B7F1C8E90")).toBe(false);
    expect(isUuidString("0b6f7a52-3a3e-4f0e-9a43-6d2b7f1c8e90x")).toBe(false);
    expect(isUuidString(1)).toBe(false);
  });

  it("値の一覧のどれかか", () => {
    expect(isOneOf(["a", "b"], "a")).toBe(true);
    expect(isOneOf(["a", "b"], "c")).toBe(false);
    expect(isOneOf(["a", "b"], 1)).toBe(false);
  });

  it("理由が 1 つでもあるか", () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ a: "required" })).toBe(true);
  });
});

describe("validateDateField", () => {
  it.each([
    [undefined, { ok: false, reason: "required" }],
    ["  ", { ok: false, reason: "required" }],
    ["2026-13-01", { ok: false, reason: "invalid_date" }],
    [20261228, { ok: false, reason: "invalid_date" }],
    ["2026-12-29", { ok: false, reason: "future_date" }],
    ["2026-12-28", { ok: true, value: "2026-12-28" }],
    ["2025-12-29", { ok: true, value: "2025-12-29" }],
  ])("%j（今日は 2026-12-28）", (input, expected) => {
    expect(validateDateField(input, "2026-12-28")).toEqual(expected);
  });
});
