import type { SpotInfoInput } from "../../shared/api";
import { SPOT_CHANGE_FIELDS, type SpotChangeField } from "../../shared/domain";
import type { spot } from "../db/schema";

// 釣り場の情報の、変わった項目を決める（詳細設計 features.md §2.1 #17・§3.2）。純粋な関数だけを置く。

// 釣り場の情報の 12 項目の、保存した形の値（列の名前ごと。空は null）
export type SpotInfoValues = Record<SpotChangeField, string | null>;

// 変わった 1 項目（spot_change の 1 行になる）
export interface SpotInfoChange {
  field: SpotChangeField;
  oldValue: string | null;
  newValue: string | null;
}

// 確かめたあとの 2 組（validateUpdateSpot の値）を、列の名前ごとの値にする
export function toSpotInfoValues(
  fee: SpotInfoInput<string>,
  fishing: SpotInfoInput<string>,
): SpotInfoValues {
  return {
    fee_status: fee.status,
    fee_note: fee.note,
    fee_source: fee.source,
    fee_source_note: fee.sourceNote,
    fee_source_url: fee.sourceUrl,
    fee_checked_on: fee.checkedOn,
    fishing_status: fishing.status,
    fishing_note: fishing.note,
    fishing_source: fishing.source,
    fishing_source_note: fishing.sourceNote,
    fishing_source_url: fishing.sourceUrl,
    fishing_checked_on: fishing.checkedOn,
  };
}

// spot の今の行を、列の名前ごとの値にする
export function spotRowInfoValues(row: typeof spot.$inferSelect): SpotInfoValues {
  return {
    fee_status: row.feeStatus,
    fee_note: row.feeNote,
    fee_source: row.feeSource,
    fee_source_note: row.feeSourceNote,
    fee_source_url: row.feeSourceUrl,
    fee_checked_on: row.feeCheckedOn,
    fishing_status: row.fishingStatus,
    fishing_note: row.fishingNote,
    fishing_source: row.fishingSource,
    fishing_source_note: row.fishingSourceNote,
    fishing_source_url: row.fishingSourceUrl,
    fishing_checked_on: row.fishingCheckedOn,
  };
}

// 今の値と新しい値を項目ごとに === で比べ、変わった項目だけを SPOT_CHANGE_FIELDS の順で返す
// （料金の 6 項目 → 釣りの可否の 6 項目）。null → null は変わらない
export function diffSpotInfo(current: SpotInfoValues, next: SpotInfoValues): SpotInfoChange[] {
  return SPOT_CHANGE_FIELDS.filter((field) => current[field] !== next[field]).map((field) => ({
    field,
    oldValue: current[field],
    newValue: next[field],
  }));
}
