// API のレスポンス型（Worker と画面で共有する）
export interface HealthResponse {
  status: "ok";
}

export type DbHealthResponse =
  { status: "ok"; appMetaRows: number } | { status: "error"; message: string };

// エラーの記号（詳細設計 auth.md §4.5）。応答の形は ErrorResponse（基本設計 §4.2）。
export type ErrorCode =
  | "unauthorized"
  | "forbidden"
  | "onboarding_required"
  | "not_found"
  | "conflict"
  | "invalid_input"
  | "internal";

export interface ErrorResponse {
  status: "error";
  code: ErrorCode;
}
