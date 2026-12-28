import { describe, expect, it } from "vitest";
import { REPORT_REASONS } from "../domain";
import { validateCreateReport } from "./report";

// UT-FT-106: 通報の規則（詳細設計 features.md §4.2.5）
const TARGET_ID = "0b6f7a52-3a3e-4f0e-9a43-6d2b7f1c8e90";
const VALID = {
  targetType: "catch",
  targetId: TARGET_ID,
  reason: "illegal",
  memo: " 保護区の中です ",
};

describe("UT-FT-106: validateCreateReport", () => {
  it("釣果への通報（メモは trim のあと）", () => {
    expect(validateCreateReport(VALID)).toEqual({
      ok: true,
      value: { ...VALID, memo: "保護区の中です" },
    });
  });

  it("釣り場への通報（メモなし）", () => {
    expect(
      validateCreateReport({ targetType: "spot", targetId: TARGET_ID, reason: "other" }),
    ).toEqual({
      ok: true,
      value: { targetType: "spot", targetId: TARGET_ID, reason: "other", memo: null },
    });
  });

  it.each(REPORT_REASONS.map((reason) => [reason]))("理由 %s は通る", (reason) => {
    expect(validateCreateReport({ ...VALID, reason })).toMatchObject({
      ok: true,
      value: { reason },
    });
  });

  it("境界: メモ 200 文字（改行入り）は通る", () => {
    const memo = `${"a".repeat(100)}\n${"b".repeat(99)}`;
    expect(validateCreateReport({ ...VALID, memo })).toEqual({
      ok: true,
      value: { ...VALID, memo },
    });
  });

  it.each([
    ["理由が foo", { reason: "foo" }, { reason: "invalid_value" }],
    ["理由がない", { reason: undefined }, { reason: "required" }],
    ["理由が null", { reason: null }, { reason: "required" }],
    ["メモ 201 文字", { memo: "a".repeat(201) }, { memo: "too_long" }],
    ["メモにタブ", { memo: "a\tb" }, { memo: "invalid_char" }],
    ["メモが数値", { memo: 1 }, { memo: "invalid_type" }],
    ["targetType が user", { targetType: "user" }, { targetType: "invalid_value" }],
    ["targetType がない", { targetType: undefined }, { targetType: "required" }],
    ["targetId が UUID の形でない", { targetId: "abc" }, { targetId: "invalid_value" }],
    ["targetId がない", { targetId: undefined }, { targetId: "required" }],
    ["targetId が空白だけ", { targetId: " " }, { targetId: "required" }],
  ])("%s", (_label, change, errors) => {
    expect(validateCreateReport({ ...VALID, ...change })).toEqual({ ok: false, errors });
  });

  it("本文がオブジェクトでなければ、必須の項目がだめ", () => {
    expect(validateCreateReport("x")).toEqual({
      ok: false,
      errors: { targetType: "required", targetId: "required", reason: "required" },
    });
  });
});
