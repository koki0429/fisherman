import { describe, expect, it } from "vitest";
import { formatManilaDateTime, isIsoDate, manilaToday } from "./date";

// UT-FT-103: 日付（詳細設計 features.md §4.1・§4.2.3）

describe("UT-FT-103: manilaToday", () => {
  it.each([
    ["2026-12-28T15:59:59.999Z", "2026-12-28"],
    ["2026-12-28T16:00:00.000Z", "2026-12-29"],
    ["2026-12-31T16:00:00.000Z", "2027-01-01"],
    ["2026-12-28T00:00:00.000Z", "2026-12-28"],
  ])("%s（UTC）→ フィリピン時間の %s", (iso, expected) => {
    expect(manilaToday(new Date(iso))).toBe(expected);
  });
});

describe("UT-FT-103: isIsoDate", () => {
  it.each(["2028-02-29", "2026-12-28", "1900-01-01", "2026-01-31", "9999-12-31"])(
    "%s は可",
    (value) => {
      expect(isIsoDate(value)).toBe(true);
    },
  );

  it.each([
    ["うるう年でない 2 月 29 日", "2026-02-29"],
    ["2 月 30 日", "2026-02-30"],
    ["13 月", "2026-13-01"],
    ["0 月", "2026-00-10"],
    ["0 日", "2026-01-00"],
    ["4 月 31 日", "2026-04-31"],
    ["月が 1 桁", "2026-1-01"],
    ["月と日が 1 桁", "2026-1-1"],
    ["前に空白", " 2026-01-01"],
    ["後ろに空白", "2026-01-01 "],
    ["時刻つき", "2026-01-01T00:00"],
    ["区切りが /", "2026/01/01"],
    ["年が 1900 より前", "1899-12-31"],
    ["年が 0099（Date.UTC が 1999 年として扱う）", "0099-01-01"],
    ["全角の数字", "２０２６-０１-０１"],
    ["空文字", ""],
  ])("%s（%s）は不可", (_label, value) => {
    expect(isIsoDate(value)).toBe(false);
  });

  it.each([
    ["数値", 20260101],
    ["null", null],
    ["undefined", undefined],
    ["Date", new Date("2026-01-01")],
  ])("文字列でない値（%s）は不可", (_label, value) => {
    expect(isIsoDate(value)).toBe(false);
  });
});

describe("UT-FT-103: formatManilaDateTime", () => {
  it.each([
    [Date.UTC(2026, 11, 28, 15, 59, 59, 999), "2026-12-28 23:59"],
    [Date.UTC(2026, 11, 28, 16, 0, 0, 0), "2026-12-29 00:00"],
    [Date.UTC(2026, 0, 1, 1, 5), "2026-01-01 09:05"],
  ])("%i → %s（フィリピン時間の YYYY-MM-DD HH:mm）", (ms, expected) => {
    expect(formatManilaDateTime(ms)).toBe(expected);
  });
});
