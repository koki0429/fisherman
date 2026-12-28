import { describe, expect, it } from "vitest";
import type { SpotInfoInput } from "../../shared/api";
import { SPOT_CHANGE_FIELDS } from "../../shared/domain";
import type { spot } from "../db/schema";
import {
  diffSpotInfo,
  type SpotInfoValues,
  spotRowInfoValues,
  toSpotInfoValues,
} from "./spot-diff";

// UT-FT-006（詳細設計 features.md §3.2 の「変わった項目の決め方」）

const UNKNOWN: SpotInfoInput<string> = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
};

const PAID: SpotInfoInput<string> = {
  status: "paid",
  note: "1 人 100 PHP",
  source: "sign",
  sourceNote: "入口の看板",
  sourceUrl: null,
  checkedOn: "2026-12-28",
};

const BANNED: SpotInfoInput<string> = {
  status: "banned",
  note: "海洋保護区",
  source: "sns",
  sourceNote: "Facebook",
  sourceUrl: "https://www.facebook.com/groups/x",
  checkedOn: "2026-12-20",
};

const ALL_UNKNOWN = toSpotInfoValues(UNKNOWN, UNKNOWN);

describe("UT-FT-006: toSpotInfoValues・spotRowInfoValues", () => {
  it("2 組を、列の名前ごとの値にする", () => {
    expect(toSpotInfoValues(PAID, BANNED)).toEqual({
      fee_status: "paid",
      fee_note: "1 人 100 PHP",
      fee_source: "sign",
      fee_source_note: "入口の看板",
      fee_source_url: null,
      fee_checked_on: "2026-12-28",
      fishing_status: "banned",
      fishing_note: "海洋保護区",
      fishing_source: "sns",
      fishing_source_note: "Facebook",
      fishing_source_url: "https://www.facebook.com/groups/x",
      fishing_checked_on: "2026-12-20",
    });
  });

  it("spot の行を、同じ形の値にする（名前・位置・日時などは入れない）", () => {
    const row: typeof spot.$inferSelect = {
      id: "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f",
      name: "桟橋",
      lat: 10.3157,
      lng: 123.8854,
      feeStatus: "paid",
      feeNote: "1 人 100 PHP",
      feeSource: "sign",
      feeSourceNote: "入口の看板",
      feeSourceUrl: null,
      feeCheckedOn: "2026-12-28",
      feeUpdatedBy: "u1",
      fishingStatus: "banned",
      fishingNote: "海洋保護区",
      fishingSource: "sns",
      fishingSourceNote: "Facebook",
      fishingSourceUrl: "https://www.facebook.com/groups/x",
      fishingCheckedOn: "2026-12-20",
      fishingUpdatedBy: "u1",
      createdBy: "u1",
      createdAt: new Date(1),
      updatedAt: new Date(2),
      hiddenAt: null,
      hiddenBy: null,
    };
    expect(spotRowInfoValues(row)).toEqual(toSpotInfoValues(PAID, BANNED));
  });
});

describe("UT-FT-006: diffSpotInfo", () => {
  it("同じ値なら 0 件（NULL → NULL は変わらない）", () => {
    expect(diffSpotInfo(ALL_UNKNOWN, { ...ALL_UNKNOWN })).toEqual([]);
  });

  it("料金の 1 項目だけ", () => {
    const next: SpotInfoValues = { ...ALL_UNKNOWN, fee_status: "free" };
    expect(diffSpotInfo(ALL_UNKNOWN, next)).toEqual([
      { field: "fee_status", oldValue: "unknown", newValue: "free" },
    ]);
  });

  it("料金を unknown に戻すと、値のあった項目だけが、値 → NULL の行になる", () => {
    const current = toSpotInfoValues(PAID, UNKNOWN);
    expect(diffSpotInfo(current, ALL_UNKNOWN)).toEqual([
      { field: "fee_status", oldValue: "paid", newValue: "unknown" },
      { field: "fee_note", oldValue: "1 人 100 PHP", newValue: null },
      { field: "fee_source", oldValue: "sign", newValue: null },
      { field: "fee_source_note", oldValue: "入口の看板", newValue: null },
      { field: "fee_checked_on", oldValue: "2026-12-28", newValue: null },
    ]);
  });

  it("両方の 12 項目が変わると、SPOT_CHANGE_FIELDS の順（料金 → 釣りの可否）に 12 件", () => {
    const current = toSpotInfoValues(
      { ...PAID, sourceUrl: "https://facebook.com/a", source: "sns" },
      { ...BANNED, status: "conditional" },
    );
    const next = toSpotInfoValues(
      {
        status: "free",
        note: "x",
        source: "other",
        sourceNote: "y",
        sourceUrl: "https://facebook.com/b",
        checkedOn: "2026-12-01",
      },
      {
        status: "allowed",
        note: "z",
        source: "government",
        sourceNote: "w",
        sourceUrl: "https://facebook.com/c",
        checkedOn: "2026-12-02",
      },
    );
    const changes = diffSpotInfo(current, next);
    expect(changes.map((change) => change.field)).toEqual([...SPOT_CHANGE_FIELDS]);
    expect(changes[0]).toEqual({ field: "fee_status", oldValue: "paid", newValue: "free" });
    expect(changes[11]).toEqual({
      field: "fishing_checked_on",
      oldValue: "2026-12-20",
      newValue: "2026-12-02",
    });
  });

  it("NULL から値・値から NULL・空文字と NULL は、どれも違う値として扱う（保存の形のまま比べる）", () => {
    const current: SpotInfoValues = { ...ALL_UNKNOWN, fee_note: "" };
    const next: SpotInfoValues = { ...ALL_UNKNOWN, fee_note: null, fishing_note: "a" };
    expect(diffSpotInfo(current, next)).toEqual([
      { field: "fee_note", oldValue: "", newValue: null },
      { field: "fishing_note", oldValue: null, newValue: "a" },
    ]);
  });
});
