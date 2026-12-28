import type { ReportTargetState } from "../../shared/api";
import type {
  FeeStatus,
  FishingStatus,
  InfoSource,
  ReportReason,
  SpotChangeRecordField,
} from "../../shared/domain";
import type { MessageKey } from "./messages";

// 値（shared/domain.ts）から文言の鍵への対応（詳細設計 features.md §2.1 #29・§4.8）。
// Record<値, MessageKey> にして、値を足したときの書き漏れを型で見つける。

export const feeStatusLabel: Record<FeeStatus, MessageKey> = {
  free: "feeFree",
  paid: "feePaid",
  unknown: "statusUnknown",
};

export const fishingStatusLabel: Record<FishingStatus, MessageKey> = {
  allowed: "fishingAllowed",
  conditional: "fishingConditional",
  banned: "fishingBanned",
  unknown: "statusUnknown",
};

export const infoSourceLabel: Record<InfoSource, MessageKey> = {
  sign: "sourceSign",
  government: "sourceGovernment",
  word_of_mouth: "sourceWordOfMouth",
  sns: "sourceSns",
  other: "sourceOther",
};

export const reportReasonLabel: Record<ReportReason, MessageKey> = {
  illegal: "reasonIllegal",
  wrong_fee: "reasonWrongFee",
  danger: "reasonDanger",
  abuse: "reasonAbuse",
  spam: "reasonSpam",
  other: "reasonOther",
};

// 変更履歴の項目の名前（登録の行は created）
export const spotChangeFieldLabel: Record<SpotChangeRecordField, MessageKey> = {
  created: "changeCreated",
  fee_status: "changeFeeStatus",
  fee_note: "changeFeeNote",
  fee_source: "changeFeeSource",
  fee_source_note: "changeFeeSourceNote",
  fee_source_url: "changeFeeSourceUrl",
  fee_checked_on: "changeFeeCheckedOn",
  fishing_status: "changeFishingStatus",
  fishing_note: "changeFishingNote",
  fishing_source: "changeFishingSource",
  fishing_source_note: "changeFishingSourceNote",
  fishing_source_url: "changeFishingSourceUrl",
  fishing_checked_on: "changeFishingCheckedOn",
};

// 通報の対象そのものの状態（API-060）
export const targetStateLabel: Record<ReportTargetState, MessageKey> = {
  visible: "targetVisible",
  hidden: "targetHidden",
  deleted: "targetDeleted",
};
