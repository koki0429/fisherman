import { describe, expect, it } from "vitest";
import { isUuid, newId } from "./ids";

// UT-FT-004（詳細設計 features.md §4.1 の ID の形）
describe("UT-FT-004: isUuid", () => {
  it("小文字の UUID は true", () => {
    expect(isUuid("0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f")).toBe(true);
  });

  it.each([
    ["大文字", "0B6F5C1E-8A2D-4C3B-9E7F-1A2B3C4D5E6F"],
    ["ハイフンなし", "0b6f5c1e8a2d4c3b9e7f1a2b3c4d5e6f"],
    ["35 文字", "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6"],
    ["37 文字", "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f0"],
    ["16 進数でない文字", "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6g"],
    ["前後の空白", " 0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f"],
    ["改行つき", "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f\n"],
    ["空文字", ""],
    ["abc", "abc"],
  ])("%s は false", (_label, value) => {
    expect(isUuid(value)).toBe(false);
  });

  it.each([
    ["数値", 1],
    ["null", null],
    ["undefined", undefined],
  ])("文字列でない値（%s）は false", (_label, value) => {
    expect(isUuid(value)).toBe(false);
  });

  it("newId は isUuid に合う値を、毎回違う値で返す", () => {
    const first = newId();
    const second = newId();

    expect(isUuid(first)).toBe(true);
    expect(isUuid(second)).toBe(true);
    expect(first).not.toBe(second);
  });
});
