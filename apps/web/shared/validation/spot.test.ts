import { describe, expect, it } from "vitest";
import {
  MAX_SPOT_VERSION,
  roundCoordinate,
  validateCreateSpot,
  validateSpotInfo,
  validateUpdateSpot,
} from "./spot";

// UT-FT-104: 釣り場の登録と、情報の更新の規則（詳細設計 features.md §4.2.2・§4.2.3。UT-FT-021・022・028・029 と同じ値を含む）
const TODAY = "2026-12-28";
const TOMORROW = "2026-12-29";

describe("UT-FT-104: roundCoordinate", () => {
  it.each([
    [10.31571234, 10.315712],
    [123.88540009, 123.8854],
    [9.9426, 9.9426],
    [10.0000005, 10.000001],
    [-10.0000004, -10],
    [90, 90],
    [-180, -180],
  ])("%d → %d（小数 6 桁）", (value, expected) => {
    expect(roundCoordinate(value)).toBe(expected);
  });

  it("-0 にならない（-0.0000001 → 0）", () => {
    expect(Object.is(roundCoordinate(-0.0000001), 0)).toBe(true);
    expect(Object.is(roundCoordinate(-0), 0)).toBe(true);
  });
});

describe("UT-FT-104: validateCreateSpot", () => {
  it("名前は trim のあと、緯度・経度は 6 桁に丸めた値を返す（UT-FT-020）", () => {
    expect(validateCreateSpot({ name: " 桟橋 ", lat: 10.31571234, lng: 123.88540009 })).toEqual({
      ok: true,
      value: { name: "桟橋", lat: 10.315712, lng: 123.8854 },
    });
  });

  it.each([
    ["名前 50 文字・緯度 90・経度 180", "a".repeat(50), 90, 180],
    ["名前 50 文字・150 バイト・緯度 -90・経度 -180", "あ".repeat(50), -90, -180],
  ])("境界は通る: %s（UT-FT-022）", (_label, name, lat, lng) => {
    expect(validateCreateSpot({ name, lat, lng })).toEqual({ ok: true, value: { name, lat, lng } });
  });

  it("緯度 -0.0000001 は 0（-0 でない）で通る（UT-FT-022）", () => {
    const result = validateCreateSpot({ name: "桟橋", lat: -0.0000001, lng: 123 });
    expect(result).toEqual({ ok: true, value: { name: "桟橋", lat: 0, lng: 123 } });
    expect(result.ok && Object.is(result.value.lat, 0)).toBe(true);
  });

  it.each([
    ["名前が空", { name: "", lat: 10, lng: 123 }, { name: "required" }],
    ["名前が空白だけ", { name: " \u3000 ", lat: 10, lng: 123 }, { name: "required" }],
    ["名前がない", { lat: 10, lng: 123 }, { name: "required" }],
    ["名前が 51 文字", { name: "a".repeat(51), lat: 10, lng: 123 }, { name: "too_long" }],
    [
      "名前が 151 バイト",
      { name: "あ".repeat(49) + "\u{1F41F}", lat: 10, lng: 123 },
      { name: "too_many_bytes" },
    ],
    ["名前に改行", { name: "桟\n橋", lat: 10, lng: 123 }, { name: "invalid_char" }],
    ["名前に \\u202E", { name: "桟\u202E橋", lat: 10, lng: 123 }, { name: "invalid_char" }],
    ["名前が数値", { name: 1, lat: 10, lng: 123 }, { name: "invalid_type" }],
    ["緯度 90.0000001", { name: "a", lat: 90.0000001, lng: 123 }, { lat: "invalid_lat" }],
    ["緯度 -90.0000001", { name: "a", lat: -90.0000001, lng: 123 }, { lat: "invalid_lat" }],
    ['緯度が文字の "10.3"', { name: "a", lat: "10.3", lng: 123 }, { lat: "invalid_lat" }],
    ["緯度が null", { name: "a", lat: null, lng: 123 }, { lat: "invalid_lat" }],
    ["緯度がない", { name: "a", lng: 123 }, { lat: "invalid_lat" }],
    ["緯度が NaN", { name: "a", lat: Number.NaN, lng: 123 }, { lat: "invalid_lat" }],
    ["緯度が Infinity", { name: "a", lat: Infinity, lng: 123 }, { lat: "invalid_lat" }],
    ["経度 180.0000001", { name: "a", lat: 10, lng: 180.0000001 }, { lng: "invalid_lng" }],
    ["経度 -180.0000001", { name: "a", lat: 10, lng: -180.0000001 }, { lng: "invalid_lng" }],
    ["経度がない", { name: "a", lat: 10 }, { lng: "invalid_lng" }],
  ])("%s", (_label, input, errors) => {
    expect(validateCreateSpot(input)).toEqual({ ok: false, errors });
  });

  it.each([
    ["配列", [{ name: "a", lat: 10, lng: 123 }]],
    ["null", null],
    ["文字列", "{}"],
  ])("本文がオブジェクトでない（%s）と、すべての項目がだめ", (_label, input) => {
    expect(validateCreateSpot(input)).toEqual({
      ok: false,
      errors: { name: "required", lat: "invalid_lat", lng: "invalid_lng" },
    });
  });
});

// 料金の正しい 1 組（有料・看板・確認日 今日）
const VALID_FEE = {
  status: "paid",
  note: "1 人 100 PHP",
  source: "sign",
  sourceNote: null,
  sourceUrl: null,
  checkedOn: TODAY,
};

// 釣りの可否の正しい 1 組（禁止・SNS）
const VALID_FISHING = {
  status: "banned",
  note: "海洋保護区",
  source: "sns",
  sourceNote: "Facebook",
  sourceUrl: "https://www.facebook.com/groups/x",
  checkedOn: "2026-12-20",
};

const UNKNOWN_INFO = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
};

describe("UT-FT-104: validateSpotInfo（料金）", () => {
  it("有料はメモを入れられる", () => {
    expect(validateSpotInfo("fee", VALID_FEE, TODAY)).toEqual({ ok: true, value: VALID_FEE });
  });

  it("無料は、メモなしで通る（空白だけのメモは空）", () => {
    const input = { ...VALID_FEE, status: "free", note: "  " };
    expect(validateSpotInfo("fee", input, TODAY)).toEqual({
      ok: true,
      value: { ...VALID_FEE, status: "free", note: null },
    });
  });

  it("未確認は、ほかの項目がすべて空なら通る（項目なし・空白だけも空）", () => {
    expect(validateSpotInfo("fee", { status: "unknown" }, TODAY)).toEqual({
      ok: true,
      value: UNKNOWN_INFO,
    });
    expect(
      validateSpotInfo("fee", { ...UNKNOWN_INFO, note: " ", sourceNote: "\u3000" }, TODAY),
    ).toEqual({ ok: true, value: UNKNOWN_INFO });
  });

  it.each([
    ["status が一覧にない（banned は料金の値でない）", { ...VALID_FEE, status: "banned" }],
    ["status がない", { ...VALID_FEE, status: undefined }],
    ["status が数値", { ...VALID_FEE, status: 1 }],
  ])("%s は invalid_value（ほかの項目は確かめない）", (_label, input) => {
    expect(validateSpotInfo("fee", input, TODAY)).toEqual({
      ok: false,
      errors: { status: "invalid_value" },
    });
  });

  it("未確認で値が残っていれば、その項目ごとに not_allowed（FR-023）", () => {
    expect(validateSpotInfo("fee", { ...VALID_FEE, status: "unknown" }, TODAY)).toEqual({
      ok: false,
      errors: { note: "not_allowed", source: "not_allowed", checkedOn: "not_allowed" },
    });
    expect(
      validateSpotInfo(
        "fee",
        { status: "unknown", sourceNote: "x", sourceUrl: "https://facebook.com/x", checkedOn: 0 },
        TODAY,
      ),
    ).toEqual({
      ok: false,
      errors: { sourceNote: "not_allowed", sourceUrl: "not_allowed", checkedOn: "not_allowed" },
    });
  });

  it.each([
    ["無料でメモあり", { ...VALID_FEE, status: "free" }, { note: "not_allowed" }],
    ["有料で情報源なし", { ...VALID_FEE, source: null }, { source: "required" }],
    ["有料で情報源が空白だけ", { ...VALID_FEE, source: " " }, { source: "required" }],
    ["情報源が一覧にない", { ...VALID_FEE, source: "facebook" }, { source: "invalid_value" }],
    ["有料で確認日なし", { ...VALID_FEE, checkedOn: null }, { checkedOn: "required" }],
    ["確認日が明日", { ...VALID_FEE, checkedOn: TOMORROW }, { checkedOn: "future_date" }],
    [
      "確認日が 2026-02-30",
      { ...VALID_FEE, checkedOn: "2026-02-30" },
      { checkedOn: "invalid_date" },
    ],
    ["確認日が 2026-1-1", { ...VALID_FEE, checkedOn: "2026-1-1" }, { checkedOn: "invalid_date" }],
    [
      "看板で URL あり",
      { ...VALID_FEE, sourceUrl: "https://facebook.com/x" },
      { sourceUrl: "not_allowed" },
    ],
    ["メモ 101 文字", { ...VALID_FEE, note: "a".repeat(101) }, { note: "too_long" }],
    ["メモに改行（1 行の項目）", { ...VALID_FEE, note: "a\nb" }, { note: "invalid_char" }],
    ["補足 51 文字", { ...VALID_FEE, sourceNote: "a".repeat(51) }, { sourceNote: "too_long" }],
    ["補足が数値", { ...VALID_FEE, sourceNote: 1 }, { sourceNote: "invalid_type" }],
  ])("%s", (_label, input, errors) => {
    expect(validateSpotInfo("fee", input, TODAY)).toEqual({ ok: false, errors });
  });

  it("情報源がないときに URL があれば、情報源は required、URL は not_allowed", () => {
    expect(
      validateSpotInfo(
        "fee",
        { ...VALID_FEE, source: null, sourceUrl: "https://facebook.com/x" },
        TODAY,
      ),
    ).toEqual({ ok: false, errors: { source: "required", sourceUrl: "not_allowed" } });
  });

  it("境界: メモ 100 文字・補足 50 文字・確認日が今日は通る（UT-FT-029）", () => {
    const input = { ...VALID_FEE, note: "あ".repeat(100), sourceNote: "a".repeat(50) };
    expect(validateSpotInfo("fee", input, TODAY)).toEqual({ ok: true, value: input });
  });

  it("today の境目: 確認日 2026-12-29 は today が 2026-12-28 なら不可、2026-12-29 なら可", () => {
    const input = { ...VALID_FEE, checkedOn: "2026-12-29" };
    expect(validateSpotInfo("fee", input, "2026-12-28")).toEqual({
      ok: false,
      errors: { checkedOn: "future_date" },
    });
    expect(validateSpotInfo("fee", input, "2026-12-29")).toEqual({ ok: true, value: input });
  });
});

describe("UT-FT-104: validateSpotInfo（釣りの可否）", () => {
  it("禁止・SNS は、URL を正規化した形にして通る（UT-FT-027）", () => {
    const input = { ...VALID_FISHING, sourceUrl: " HTTPS://WWW.FACEBOOK.COM/groups/x " };
    expect(validateSpotInfo("fishing", input, TODAY)).toEqual({ ok: true, value: VALID_FISHING });
  });

  it("条件付きは内容（複数行・\\r\\n は \\n に）を入れられる。境界の 200 文字", () => {
    const note = `${"a".repeat(99)}\r\n${"b".repeat(100)}`;
    const input = { ...VALID_FISHING, status: "conditional", note };
    expect(validateSpotInfo("fishing", input, TODAY)).toEqual({
      ok: true,
      value: { ...VALID_FISHING, status: "conditional", note: note.replace("\r\n", "\n") },
    });
  });

  it("未確認は通る", () => {
    expect(validateSpotInfo("fishing", UNKNOWN_INFO, TODAY)).toEqual({
      ok: true,
      value: UNKNOWN_INFO,
    });
  });

  it.each([
    ["釣り可で内容あり", { ...VALID_FISHING, status: "allowed" }, { note: "not_allowed" }],
    [
      "status が paid（料金の値）",
      { ...VALID_FISHING, status: "paid" },
      { status: "invalid_value" },
    ],
    ["内容 201 文字", { ...VALID_FISHING, note: "a".repeat(201) }, { note: "too_long" }],
    ["内容にタブ", { ...VALID_FISHING, note: "a\tb" }, { note: "invalid_char" }],
    ["SNS で URL なし", { ...VALID_FISHING, sourceUrl: null }, { sourceUrl: "required" }],
    ["SNS で URL が空白だけ", { ...VALID_FISHING, sourceUrl: "  " }, { sourceUrl: "required" }],
    [
      "URL が http://",
      { ...VALID_FISHING, sourceUrl: "http://www.facebook.com/x" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL が javascript:",
      { ...VALID_FISHING, sourceUrl: "javascript:alert(1)" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL のドメインが違う",
      { ...VALID_FISHING, sourceUrl: "https://evil-facebook.com/x" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL の末尾に点",
      { ...VALID_FISHING, sourceUrl: "https://facebook.com./x" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL にユーザー名",
      { ...VALID_FISHING, sourceUrl: "https://名前@facebook.com/x" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL にポート",
      { ...VALID_FISHING, sourceUrl: "https://facebook.com:8443/x" },
      { sourceUrl: "invalid_url" },
    ],
    [
      "URL が正規化で 501 バイト",
      { ...VALID_FISHING, sourceUrl: `https://www.facebook.com/${"a".repeat(476)}` },
      { sourceUrl: "invalid_url" },
    ],
    ["URL が数値", { ...VALID_FISHING, sourceUrl: 1 }, { sourceUrl: "invalid_url" }],
  ])("%s", (_label, input, errors) => {
    expect(validateSpotInfo("fishing", input, TODAY)).toEqual({ ok: false, errors });
  });

  it("境界: URL がちょうど 500 バイトは通る（UT-FT-029）", () => {
    const sourceUrl = `https://www.facebook.com/${"a".repeat(475)}`;
    expect(sourceUrl.length).toBe(500);
    const input = { ...VALID_FISHING, sourceUrl };
    expect(validateSpotInfo("fishing", input, TODAY)).toEqual({ ok: true, value: input });
  });
});

describe("UT-FT-104: validateUpdateSpot", () => {
  const VALID = {
    version: 1767000000000,
    fee: VALID_FEE,
    fishing: VALID_FISHING,
    note: " 看板で確認 ",
  };

  it("2 組と備考（trim のあと）と version を返す", () => {
    expect(validateUpdateSpot(VALID, TODAY)).toEqual({
      ok: true,
      value: { version: 1767000000000, fee: VALID_FEE, fishing: VALID_FISHING, note: "看板で確認" },
    });
  });

  it("備考なし・version 0・2 組とも未確認は通る", () => {
    expect(
      validateUpdateSpot({ version: 0, fee: UNKNOWN_INFO, fishing: { status: "unknown" } }, TODAY),
    ).toEqual({
      ok: true,
      value: { version: 0, fee: UNKNOWN_INFO, fishing: UNKNOWN_INFO, note: null },
    });
  });

  it("境界: version が MAX_SPOT_VERSION（8.64e15 − 1。version + 1 が Date の最大の時刻）は通る", () => {
    expect(MAX_SPOT_VERSION).toBe(8_639_999_999_999_999);
    expect(new Date(MAX_SPOT_VERSION + 1).getTime()).toBe(8.64e15);
    const result = validateUpdateSpot({ ...VALID, version: MAX_SPOT_VERSION }, TODAY);
    expect(result).toEqual({
      ok: true,
      value: {
        version: MAX_SPOT_VERSION,
        fee: VALID_FEE,
        fishing: VALID_FISHING,
        note: "看板で確認",
      },
    });
  });

  it("境界: 備考 100 文字は通る", () => {
    const result = validateUpdateSpot({ ...VALID, note: "あ".repeat(100) }, TODAY);
    expect(result).toEqual({
      ok: true,
      value: {
        version: 1767000000000,
        fee: VALID_FEE,
        fishing: VALID_FISHING,
        note: "あ".repeat(100),
      },
    });
  });

  it.each([
    ["version が文字", { ...VALID, version: "1767000000000" }, { version: "invalid_version" }],
    ["version が負", { ...VALID, version: -1 }, { version: "invalid_version" }],
    ["version が小数", { ...VALID, version: 1.5 }, { version: "invalid_version" }],
    ["version が安全な整数の外", { ...VALID, version: 2 ** 53 }, { version: "invalid_version" }],
    [
      "version が 8.64e15（version + 1 が Date の範囲の外）",
      { ...VALID, version: 8.64e15 },
      { version: "invalid_version" },
    ],
    [
      "version が Number.MAX_SAFE_INTEGER",
      { ...VALID, version: Number.MAX_SAFE_INTEGER },
      { version: "invalid_version" },
    ],
    ["version がない", { ...VALID, version: undefined }, { version: "invalid_version" }],
    ["fee がない", { ...VALID, fee: undefined }, { fee: "required" }],
    ["fee が null", { ...VALID, fee: null }, { fee: "required" }],
    ["fishing が配列", { ...VALID, fishing: [VALID_FISHING] }, { fishing: "required" }],
    ["備考 101 文字", { ...VALID, note: "a".repeat(101) }, { note: "too_long" }],
    ["備考に改行", { ...VALID, note: "a\nb" }, { note: "invalid_char" }],
  ])("%s", (_label, input, errors) => {
    expect(validateUpdateSpot(input, TODAY)).toEqual({ ok: false, errors });
  });

  it("2 組の中の理由は、fee.・fishing. を付けた項目の名前で返す", () => {
    const input = {
      ...VALID,
      fee: { ...VALID_FEE, source: null, checkedOn: TOMORROW },
      fishing: { ...VALID_FISHING, sourceUrl: null },
    };
    expect(validateUpdateSpot(input, TODAY)).toEqual({
      ok: false,
      errors: {
        "fee.source": "required",
        "fee.checkedOn": "future_date",
        "fishing.sourceUrl": "required",
      },
    });
  });

  it("本文がオブジェクトでなければ、version・fee・fishing がだめ", () => {
    expect(validateUpdateSpot(null, TODAY)).toEqual({
      ok: false,
      errors: { version: "invalid_version", fee: "required", fishing: "required" },
    });
  });
});
