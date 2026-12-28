// 値の一覧（詳細設計 features.md §2.1 #3・§2.2・§4.2）。画面とサーバーで同じものを使う。
// DB には CHECK 制約を付けず、正しさは API で確かめる（規則をここと shared/validation/ の 1 か所にするため）。

// 料金（FR-021）
export const FEE_STATUSES = ["free", "paid", "unknown"] as const;
export type FeeStatus = (typeof FEE_STATUSES)[number];

// 釣りの可否（FR-022）
export const FISHING_STATUSES = ["allowed", "conditional", "banned", "unknown"] as const;
export type FishingStatus = (typeof FISHING_STATUSES)[number];

// 情報源（FR-023）
export const INFO_SOURCES = ["sign", "government", "word_of_mouth", "sns", "other"] as const;
export type InfoSource = (typeof INFO_SOURCES)[number];

// 通報の理由（FR-030）
export const REPORT_REASONS = ["illegal", "wrong_fee", "danger", "abuse", "spam", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

// 通報の対象（FR-030）
export const REPORT_TARGET_TYPES = ["catch", "spot"] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

// 通報の対応状況（本書の範囲では常に open。変えるのは FR-031）
export type ReportStatus = "open" | "resolved" | "dismissed";

// 変更履歴の項目（FR-024）。この順番で並べる（料金の 6 項目 → 釣りの可否の 6 項目）
export const SPOT_CHANGE_FIELDS = [
  "fee_status",
  "fee_note",
  "fee_source",
  "fee_source_note",
  "fee_source_url",
  "fee_checked_on",
  "fishing_status",
  "fishing_note",
  "fishing_source",
  "fishing_source_note",
  "fishing_source_url",
  "fishing_checked_on",
] as const;
export type SpotChangeField = (typeof SPOT_CHANGE_FIELDS)[number];

// spot_change.field の値（登録の行は created）
export type SpotChangeRecordField = "created" | SpotChangeField;
