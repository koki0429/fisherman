import type { CreateReportRequest } from "../api";
import { REPORT_REASONS, REPORT_TARGET_TYPES } from "../domain";
import {
  isEmptyValue,
  isOneOf,
  isUuidString,
  readField,
  hasErrors,
  type ValidationResult,
} from "./fields";
import { validateText, type TextError, type TextRule } from "./text-field";

// 通報の規則（詳細設計 features.md §2.1 #16・§4.2.5）。画面とサーバーで同じものを使う。

export const REPORT_MEMO_RULE: TextRule = { required: false, max: 200, multiline: true };

export type CreateReportField = "targetType" | "targetId" | "reason" | "memo";
export type CreateReportError = TextError | "invalid_value";

// 空なら required、値の一覧にない・形が違うなら invalid_value
function requiredReason(value: unknown): CreateReportError {
  return isEmptyValue(value) ? "required" : "invalid_value";
}

// API-050 の要求。対象が「あって、表示中」かは、サーバーが保存の SQL で確かめる（§2.5）
export function validateCreateReport(
  input: unknown,
): ValidationResult<CreateReportRequest, CreateReportField, CreateReportError> {
  const errors: Partial<Record<CreateReportField, CreateReportError>> = {};

  const targetType = readField(input, "targetType");
  if (!isOneOf(REPORT_TARGET_TYPES, targetType)) {
    errors.targetType = requiredReason(targetType);
  }
  const targetId = readField(input, "targetId");
  if (!isUuidString(targetId)) {
    errors.targetId = requiredReason(targetId);
  }
  const reason = readField(input, "reason");
  if (!isOneOf(REPORT_REASONS, reason)) {
    errors.reason = requiredReason(reason);
  }
  const memo = validateText(readField(input, "memo"), REPORT_MEMO_RULE);
  if (!memo.ok) {
    errors.memo = memo.reason;
  }

  if (
    hasErrors(errors) ||
    !isOneOf(REPORT_TARGET_TYPES, targetType) ||
    !isUuidString(targetId) ||
    !isOneOf(REPORT_REASONS, reason) ||
    !memo.ok
  ) {
    return { ok: false, errors };
  }
  return { ok: true, value: { targetType, targetId, reason, memo: memo.value } };
}
