// API のレスポンス型（Worker と画面で共有する）
export interface HealthResponse {
  status: "ok";
}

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

// API-091。失敗（503）は ErrorResponse の形（code: "internal"）
export type DbHealthResponse = { status: "ok"; appMetaRows: number } | ErrorResponse;

// API-010 GET /api/me（詳細設計 auth.md §4.2）。メールアドレス・ID は入れない
export interface MeResponse {
  status: "ok";
  // 同意前は null
  displayName: string | null;
  onboarded: boolean;
  isAdmin: boolean;
}

// API-011 POST /api/me/onboarding の要求（§4.3）
export interface OnboardingRequest {
  acceptTerms: true;
  displayName: string;
}

export interface OnboardingResponse {
  status: "ok";
}
