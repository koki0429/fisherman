import type { ErrorCode, HealthResponse, MeResponse, OnboardingRequest } from "../shared/api";
import { GOOGLE_AUTH_ORIGIN } from "../shared/auth";
import { assignLocation } from "./navigation";

export async function fetchHealth(fetchFn: typeof fetch = fetch): Promise<HealthResponse> {
  const response = await fetchFn("/api/health");
  if (!response.ok) {
    throw new Error(`Health check failed: HTTP ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}

// 本文から code を読み取れなかったときは "unknown"（詳細設計 auth.md §2.1 #22）
export type ApiErrorCode = ErrorCode | "unknown";

// API が 2xx 以外を返したときの例外。通信の失敗はこれにせず、fetch の例外のまま投げる
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;

  constructor(status: number, code: ApiErrorCode) {
    super(`API error: HTTP ${status} ${code}`);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

// ErrorCode のすべて（Record にすることで、ErrorCode に足したときの書き漏れを型で見つける）
const knownErrorCodes: Record<ErrorCode, true> = {
  unauthorized: true,
  forbidden: true,
  onboarding_required: true,
  not_found: true,
  conflict: true,
  invalid_input: true,
  rate_limited: true,
  internal: true,
};

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(knownErrorCodes, value);
}

// JSON のオブジェクトの項目を 1 つ読む（オブジェクトでなければ undefined）
function readField(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null ? Reflect.get(body, name) : undefined;
}

async function readErrorCode(response: Response): Promise<ApiErrorCode> {
  try {
    const code = readField(await response.json(), "code");
    return isErrorCode(code) ? code : "unknown";
  } catch {
    // 本文が JSON でない
    return "unknown";
  }
}

// 画面からの API の呼び出しは、すべてここを通す。2xx 以外の扱いはここにだけ書く（§2.1 #22）
async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init);
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorCode(response));
  }
  return response;
}

// 書き込みの要求（§4.1 の Origin・Content-Type の確認に合う形）
function postJson(path: string, body: unknown): Promise<Response> {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// API-010 GET /api/me
export async function fetchMe(): Promise<MeResponse> {
  const response = await request("/api/me");
  return (await response.json()) as MeResponse;
}

// API-011 POST /api/me/onboarding（詳細設計 auth.md §3.4・§4.3）。400・409 などは ApiError で投げる
export async function submitOnboarding(body: OnboardingRequest): Promise<void> {
  await postJson("/api/me/onboarding", body);
}

// API-001。応答の url の送り先が Google のときだけ移る（よそのサイトに移されないように。§4.6 SCR-01）
export async function startGoogleSignIn(): Promise<void> {
  const response = await postJson("/api/auth/sign-in/social", { provider: "google" });
  const url = readField(await response.json(), "url");
  if (typeof url !== "string" || !URL.canParse(url) || new URL(url).origin !== GOOGLE_AUTH_ORIGIN) {
    throw new Error("Unexpected sign-in URL");
  }
  assignLocation(url);
}

// API-003。4xx を成功として扱うかは画面が決める（§3.5 の 3）
export async function signOut(): Promise<void> {
  await postJson("/api/auth/sign-out", {});
}
