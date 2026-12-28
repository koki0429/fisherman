import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "./cursor";

// UT-FT-004（詳細設計 features.md §4.1 の続きの印）
const ID = "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f";

describe("UT-FT-004: encodeCursor・decodeCursor", () => {
  it("encodeCursor は <時刻>_<id> の形", () => {
    expect(encodeCursor(1767000000000, ID)).toBe(`1767000000000_${ID}`);
  });

  it.each([1767000000000, 0, 999_999_999_999_999])("往復で同じ値に戻る（%i）", (at) => {
    expect(decodeCursor(encodeCursor(at, ID))).toEqual({ at, id: ID });
  });

  it.each([
    ["x_y", "x_y"],
    ["数だけ", "123"],
    ["16 桁の数", `1234567890123456_${ID}`],
    ["UUID でない後半", "1767000000000_abc"],
    ["大文字の UUID", `1767000000000_${ID.toUpperCase()}`],
    ["負の数", `-1_${ID}`],
    ["小数", `1.5_${ID}`],
    ["区切りが 2 つ", `1767000000000__${ID}`],
    ["空文字", ""],
  ])("%s は null", (_label, value) => {
    expect(decodeCursor(value)).toBeNull();
  });
});
