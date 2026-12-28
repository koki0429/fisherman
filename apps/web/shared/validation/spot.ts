import type { CreateSpotRequest, SpotInfoInput, UpdateSpotRequest } from "../api";
import {
  FEE_STATUSES,
  FISHING_STATUSES,
  INFO_SOURCES,
  type FeeStatus,
  type FishingStatus,
  type InfoSource,
} from "../domain";
import {
  isEmptyValue,
  isOneOf,
  isPlainObject,
  readField,
  hasErrors,
  validateDateField,
  type DateFieldError,
  type ValidationResult,
} from "./fields";
import { normalizeSnsUrl } from "./sns-url";
import { validateText, type TextError, type TextRule } from "./text-field";

// 釣り場の登録と、情報の更新の規則（詳細設計 features.md §2.1 #14・§4.2.2・§4.2.3）。画面とサーバーで同じものを使う。

// 自由入力の項目（§4.2.1 の表）
export const SPOT_NAME_RULE: TextRule = { required: true, max: 50, multiline: false };
export const FEE_NOTE_RULE: TextRule = { required: false, max: 100, multiline: false };
export const FISHING_NOTE_RULE: TextRule = { required: false, max: 200, multiline: true };
export const SOURCE_NOTE_RULE: TextRule = { required: false, max: 50, multiline: false };
export const CHANGE_NOTE_RULE: TextRule = { required: false, max: 100, multiline: false };

// 緯度・経度を小数 6 桁に丸める。-0 は 0 にする（§4.2.2）
export function roundCoordinate(value: number): number {
  const rounded = Math.round(value * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
}

// JSON の数値で有限で、−limit 以上 limit 以下（丸める前の値で判定する。文字の "10.3" は不可）
function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -limit && value <= limit;
}

export type CreateSpotField = "name" | "lat" | "lng";
export type CreateSpotError = TextError | "invalid_lat" | "invalid_lng";

// API-031 の要求（§4.2.2）。通れば、名前は trim() のあと、緯度・経度は丸めたあとの値
export function validateCreateSpot(
  input: unknown,
): ValidationResult<CreateSpotRequest, CreateSpotField, CreateSpotError> {
  const errors: Partial<Record<CreateSpotField, CreateSpotError>> = {};
  const name = validateText(readField(input, "name"), SPOT_NAME_RULE);
  if (!name.ok) {
    errors.name = name.reason;
  }
  const lat = readField(input, "lat");
  if (!isCoordinate(lat, 90)) {
    errors.lat = "invalid_lat";
  }
  const lng = readField(input, "lng");
  if (!isCoordinate(lng, 180)) {
    errors.lng = "invalid_lng";
  }
  // name.value が null になるのは任意の項目だけ（名前は必須なので、通れば文字）
  if (
    hasErrors(errors) ||
    !name.ok ||
    name.value === null ||
    !isCoordinate(lat, 90) ||
    !isCoordinate(lng, 180)
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { name: name.value, lat: roundCoordinate(lat), lng: roundCoordinate(lng) },
  };
}

export type SpotInfoKind = "fee" | "fishing";
export type SpotInfoField = "status" | "note" | "source" | "sourceNote" | "sourceUrl" | "checkedOn";
export type SpotInfoError =
  TextError | DateFieldError | "invalid_value" | "not_allowed" | "invalid_url";

type SpotInfoResult<S extends string> = ValidationResult<
  SpotInfoInput<S>,
  SpotInfoField,
  SpotInfoError
>;

// status 以外の 5 つの項目
const DETAIL_FIELDS = ["note", "source", "sourceNote", "sourceUrl", "checkedOn"] as const;

function validateInfo<S extends string>(
  statuses: readonly S[],
  noteStatuses: readonly S[],
  noteRule: TextRule,
  input: unknown,
  today: string,
): SpotInfoResult<S> {
  const status = readField(input, "status");
  if (!isOneOf(statuses, status)) {
    return { ok: false, errors: { status: "invalid_value" } };
  }
  const errors: Partial<Record<SpotInfoField, SpotInfoError>> = {};

  // 未確認は、ほかの項目がすべて空（値が残ったまま「未確認」にさせない。FR-023）
  if (status === "unknown") {
    for (const field of DETAIL_FIELDS) {
      if (!isEmptyValue(readField(input, field))) {
        errors[field] = "not_allowed";
      }
    }
    if (hasErrors(errors)) {
      return { ok: false, errors };
    }
    const value = {
      status,
      note: null,
      source: null,
      sourceNote: null,
      sourceUrl: null,
      checkedOn: null,
    };
    return { ok: true, value };
  }

  // メモ・内容: 決まった値のときだけ入れられる
  let note: string | null = null;
  const rawNote = readField(input, "note");
  if (noteStatuses.includes(status)) {
    const result = validateText(rawNote, noteRule);
    if (result.ok) {
      note = result.value;
    } else {
      errors.note = result.reason;
    }
  } else if (!isEmptyValue(rawNote)) {
    errors.note = "not_allowed";
  }

  // 情報源: 必須で、値の一覧のどれか
  let source: InfoSource | null = null;
  const rawSource = readField(input, "source");
  if (isEmptyValue(rawSource)) {
    errors.source = "required";
  } else if (isOneOf(INFO_SOURCES, rawSource)) {
    source = rawSource;
  } else {
    errors.source = "invalid_value";
  }

  // 情報源の補足: 任意
  let sourceNote: string | null = null;
  const sourceNoteResult = validateText(readField(input, "sourceNote"), SOURCE_NOTE_RULE);
  if (sourceNoteResult.ok) {
    sourceNote = sourceNoteResult.value;
  } else {
    errors.sourceNote = sourceNoteResult.reason;
  }

  // URL: 情報源が SNS なら必須で、SNS の URL の条件（§4.3）を通ること。SNS 以外で値があれば不可（Q-020）
  let sourceUrl: string | null = null;
  const rawSourceUrl = readField(input, "sourceUrl");
  if (source === "sns") {
    if (isEmptyValue(rawSourceUrl)) {
      errors.sourceUrl = "required";
    } else {
      const result = normalizeSnsUrl(rawSourceUrl);
      if (result.ok) {
        sourceUrl = result.value;
      } else {
        errors.sourceUrl = result.reason;
      }
    }
  } else if (!isEmptyValue(rawSourceUrl)) {
    errors.sourceUrl = "not_allowed";
  }

  // 確認日: 必須で、実在する日で、フィリピン時間の今日以前
  let checkedOn: string | null = null;
  const checkedOnResult = validateDateField(readField(input, "checkedOn"), today);
  if (checkedOnResult.ok) {
    checkedOn = checkedOnResult.value;
  } else {
    errors.checkedOn = checkedOnResult.reason;
  }

  if (hasErrors(errors)) {
    return { ok: false, errors };
  }
  return { ok: true, value: { status, note, source, sourceNote, sourceUrl, checkedOn } };
}

// 料金・釣りの可否のどちらか 1 組（§4.2.3）。today はフィリピン時間の今日（manilaToday）
export function validateSpotInfo(
  kind: "fee",
  input: unknown,
  today: string,
): SpotInfoResult<FeeStatus>;
export function validateSpotInfo(
  kind: "fishing",
  input: unknown,
  today: string,
): SpotInfoResult<FishingStatus>;
export function validateSpotInfo(
  kind: SpotInfoKind,
  input: unknown,
  today: string,
): SpotInfoResult<FeeStatus> | SpotInfoResult<FishingStatus> {
  return kind === "fee"
    ? validateInfo<FeeStatus>(FEE_STATUSES, ["paid"], FEE_NOTE_RULE, input, today)
    : validateInfo<FishingStatus>(
        FISHING_STATUSES,
        ["conditional", "banned"],
        FISHING_NOTE_RULE,
        input,
        today,
      );
}

// version（= updated_at の ms）の上限。Date が表せる最大の時刻は 8.64e15 ms で、サーバーは新しい updated_at を
// max(今の時刻, version + 1) にするので、version + 1 も 8.64e15 以下になるよう、8.64e15 より小さい値に絞る（§4.2.3）
export const MAX_SPOT_VERSION = 8.64e15 - 1;

export type UpdateSpotErrorKey =
  "version" | "fee" | "fishing" | "note" | `fee.${SpotInfoField}` | `fishing.${SpotInfoField}`;
export type UpdateSpotError = SpotInfoError | "invalid_version";

// API-033 の要求（§4.2.3）。だめなときの項目の名前は "version"・"fee"・"fee.source"・"note" などの形
export function validateUpdateSpot(
  input: unknown,
  today: string,
): ValidationResult<UpdateSpotRequest, UpdateSpotErrorKey, UpdateSpotError> {
  const errors: Partial<Record<UpdateSpotErrorKey, UpdateSpotError>> = {};

  const version = readField(input, "version");
  const versionOk =
    typeof version === "number" &&
    Number.isSafeInteger(version) &&
    version >= 0 &&
    version <= MAX_SPOT_VERSION;
  if (!versionOk) {
    errors.version = "invalid_version";
  }

  // 2 組は必ず両方送る（一部だけの更新はしない）
  const rawFee = readField(input, "fee");
  let fee: SpotInfoInput<FeeStatus> | null = null;
  if (isPlainObject(rawFee)) {
    const result = validateSpotInfo("fee", rawFee, today);
    if (result.ok) {
      fee = result.value;
    } else {
      for (const [field, reason] of Object.entries(result.errors)) {
        errors[`fee.${field as SpotInfoField}`] = reason;
      }
    }
  } else {
    errors.fee = "required";
  }

  const rawFishing = readField(input, "fishing");
  let fishing: SpotInfoInput<FishingStatus> | null = null;
  if (isPlainObject(rawFishing)) {
    const result = validateSpotInfo("fishing", rawFishing, today);
    if (result.ok) {
      fishing = result.value;
    } else {
      for (const [field, reason] of Object.entries(result.errors)) {
        errors[`fishing.${field as SpotInfoField}`] = reason;
      }
    }
  } else {
    errors.fishing = "required";
  }

  const note = validateText(readField(input, "note"), CHANGE_NOTE_RULE);
  if (!note.ok) {
    errors.note = note.reason;
  }

  if (hasErrors(errors) || !versionOk || fee === null || fishing === null || !note.ok) {
    return { ok: false, errors };
  }
  return { ok: true, value: { version, fee, fishing, note: note.value } };
}
