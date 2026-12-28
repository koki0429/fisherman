import { describe, expect, it } from "vitest";
import { validateCreateCatch } from "./catch";

// UT-FT-105: 釣果の投稿の規則（詳細設計 features.md §4.2.4。UT-FT-041・042 と同じ値）
const TODAY = "2026-12-28";
const SPOT_ID = "0b6f7a52-3a3e-4f0e-9a43-6d2b7f1c8e90";

const FULL = {
  spotId: SPOT_ID,
  caughtOn: TODAY,
  species: " アジ ",
  sizeText: "25cm",
  count: 3,
  body: "朝まずめに\r\n釣れた",
};

describe("UT-FT-105: validateCreateCatch（通る）", () => {
  it("全項目あり: 文字は trim のあと、本文の改行は \\n", () => {
    expect(validateCreateCatch(FULL, TODAY)).toEqual({
      ok: true,
      value: { ...FULL, species: "アジ", body: "朝まずめに\n釣れた" },
    });
  });

  it("必須だけ: 任意の項目は null", () => {
    expect(validateCreateCatch({ spotId: SPOT_ID, caughtOn: "2026-01-01" }, TODAY)).toEqual({
      ok: true,
      value: {
        spotId: SPOT_ID,
        caughtOn: "2026-01-01",
        species: null,
        sizeText: null,
        count: null,
        body: null,
      },
    });
  });

  it.each([
    ["本文 500 文字（改行入り）", { body: `${"あ".repeat(250)}\n${"い".repeat(249)}` }],
    ["数 1", { count: 1 }],
    ["数 999", { count: 999 }],
    ["数が null", { count: null }],
    ["種類 50 文字", { species: "a".repeat(50) }],
    ["釣った日が今日", { caughtOn: TODAY }],
  ])("境界: %s（UT-FT-042）", (_label, change) => {
    const result = validateCreateCatch({ ...FULL, ...change }, TODAY);
    expect(result.ok).toBe(true);
    expect(result).toMatchObject({ ok: true, value: change });
  });
});

describe("UT-FT-105: validateCreateCatch（だめ）", () => {
  it.each([
    ["釣り場なし", { spotId: undefined }, { spotId: "required" }],
    ["釣り場が空文字", { spotId: "" }, { spotId: "required" }],
    ["spotId が UUID の形でない", { spotId: "abc" }, { spotId: "invalid_value" }],
    ["spotId が大文字の UUID", { spotId: SPOT_ID.toUpperCase() }, { spotId: "invalid_value" }],
    ["spotId が数値", { spotId: 1 }, { spotId: "invalid_value" }],
    ["釣った日なし", { caughtOn: null }, { caughtOn: "required" }],
    ["釣った日が明日", { caughtOn: "2026-12-29" }, { caughtOn: "future_date" }],
    ["釣った日が 2026-02-29", { caughtOn: "2026-02-29" }, { caughtOn: "invalid_date" }],
    ["本文 501 文字", { body: "a".repeat(501) }, { body: "too_long" }],
    ["本文 1,501 バイト", { body: "あ".repeat(499) + "\u{1F41F}" }, { body: "too_many_bytes" }],
    ["本文にタブ", { body: "a\tb" }, { body: "invalid_char" }],
    ["種類 51 文字", { species: "a".repeat(51) }, { species: "too_long" }],
    ["大きさに改行", { sizeText: "25\ncm" }, { sizeText: "invalid_char" }],
    ["数 0", { count: 0 }, { count: "invalid_count" }],
    ["数 1000", { count: 1000 }, { count: "invalid_count" }],
    ["数 1.5", { count: 1.5 }, { count: "invalid_count" }],
    ['数が文字の "3"', { count: "3" }, { count: "invalid_count" }],
    ["数が NaN", { count: Number.NaN }, { count: "invalid_count" }],
  ])("%s（UT-FT-041）", (_label, change, errors) => {
    expect(validateCreateCatch({ ...FULL, ...change }, TODAY)).toEqual({ ok: false, errors });
  });

  it("FR-010: 釣り場なし・釣った日なし・本文 501 文字は、すべての理由を返す", () => {
    expect(validateCreateCatch({ body: "a".repeat(501) }, TODAY)).toEqual({
      ok: false,
      errors: { spotId: "required", caughtOn: "required", body: "too_long" },
    });
  });

  it("本文がオブジェクトでなければ、必須の項目がだめ", () => {
    expect(validateCreateCatch([FULL], TODAY)).toEqual({
      ok: false,
      errors: { spotId: "required", caughtOn: "required" },
    });
  });
});
