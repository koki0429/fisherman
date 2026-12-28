import type { CreateCatchRequest } from "../api";
import {
  isEmptyValue,
  isUuidString,
  readField,
  hasErrors,
  validateDateField,
  type DateFieldError,
  type ValidationResult,
} from "./fields";
import { validateText, type TextError, type TextRule } from "./text-field";

// 釣果の投稿の規則（詳細設計 features.md §2.1 #15・§4.2.4）。画面とサーバーで同じものを使う。

// 自由入力の項目（§4.2.1 の表）
export const CATCH_SPECIES_RULE: TextRule = { required: false, max: 50, multiline: false };
export const CATCH_SIZE_RULE: TextRule = { required: false, max: 50, multiline: false };
export const CATCH_BODY_RULE: TextRule = { required: false, max: 500, multiline: true };

// 数の範囲
export const CATCH_COUNT_MIN = 1;
export const CATCH_COUNT_MAX = 999;

export type CreateCatchField = "spotId" | "caughtOn" | "species" | "sizeText" | "count" | "body";
export type CreateCatchError = TextError | DateFieldError | "invalid_value" | "invalid_count";

// API-021 の要求。today はフィリピン時間の今日（manilaToday）。
// 釣り場が「あって、非表示でない」かは、サーバーが保存の SQL で確かめる（§2.5）
export function validateCreateCatch(
  input: unknown,
  today: string,
): ValidationResult<CreateCatchRequest, CreateCatchField, CreateCatchError> {
  const errors: Partial<Record<CreateCatchField, CreateCatchError>> = {};

  const spotId = readField(input, "spotId");
  if (isEmptyValue(spotId)) {
    errors.spotId = "required";
  } else if (!isUuidString(spotId)) {
    errors.spotId = "invalid_value";
  }

  const caughtOn = validateDateField(readField(input, "caughtOn"), today);
  if (!caughtOn.ok) {
    errors.caughtOn = caughtOn.reason;
  }

  const species = validateText(readField(input, "species"), CATCH_SPECIES_RULE);
  if (!species.ok) {
    errors.species = species.reason;
  }
  const sizeText = validateText(readField(input, "sizeText"), CATCH_SIZE_RULE);
  if (!sizeText.ok) {
    errors.sizeText = sizeText.reason;
  }

  // 数: 任意。JSON の数値の整数で 1〜999（"3"・1.5 は不可）
  const rawCount = readField(input, "count");
  let count: number | null = null;
  if (rawCount !== undefined && rawCount !== null) {
    if (
      typeof rawCount === "number" &&
      Number.isInteger(rawCount) &&
      rawCount >= CATCH_COUNT_MIN &&
      rawCount <= CATCH_COUNT_MAX
    ) {
      count = rawCount;
    } else {
      errors.count = "invalid_count";
    }
  }

  const body = validateText(readField(input, "body"), CATCH_BODY_RULE);
  if (!body.ok) {
    errors.body = body.reason;
  }

  if (
    hasErrors(errors) ||
    !isUuidString(spotId) ||
    !caughtOn.ok ||
    !species.ok ||
    !sizeText.ok ||
    !body.ok
  ) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      spotId,
      caughtOn: caughtOn.value,
      species: species.value,
      sizeText: sizeText.value,
      count,
      body: body.value,
    },
  };
}
