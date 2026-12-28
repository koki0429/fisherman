import type {
  AdminReportsResponse,
  CatchListResponse,
  CreateCatchRequest,
  CreateReportRequest,
  CreatedResponse,
  CreateSpotRequest,
  ErrorCode,
  HealthResponse,
  MeResponse,
  OnboardingRequest,
  SpotChangesResponse,
  SpotDetailResponse,
  SpotListResponse,
  UpdateSpotRequest,
  UpdateSpotResponse,
  VisibilityRequest,
} from "../shared/api";
import { GOOGLE_AUTH_ORIGIN } from "../shared/auth";
import { isUuidString } from "../shared/validation/fields";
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

// 書き込みの要求（auth.md §4.1 の Origin・Content-Type の確認に合う形。features.md §2.1 #27）。
// Content-Type: application/json は、本文のない DELETE にも必ず付ける
function sendJson(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Response> {
  return request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

// 読み込みの要求。応答の本文を JSON として返す
async function getJson<T>(path: string): Promise<T> {
  const response = await request(path);
  return (await response.json()) as T;
}

// クエリを URLSearchParams で作る。値が空（undefined・null・空文字）の項目は付けない
function withQuery(path: string, params: Record<string, string | null | undefined>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(name, value);
    }
  }
  const text = query.toString();
  return text === "" ? path : `${path}?${text}`;
}

// パスの中の ID。UUID の形でない ID（".." など。送るとパスが変わる）は送らずに、サーバーと同じ
// 404 not_found の ApiError で投げる（形の違う ID はサーバーも D1 を読まずに 404。features.md §2.3）。
// 呼ぶ関数はどれも async にし、同期の例外ではなく失敗した Promise で返す
function segment(id: string): string {
  if (!isUuidString(id)) {
    throw new ApiError(404, "not_found");
  }
  return id;
}

// API-010 GET /api/me
export async function fetchMe(): Promise<MeResponse> {
  const response = await request("/api/me");
  return (await response.json()) as MeResponse;
}

// API-011 POST /api/me/onboarding（詳細設計 auth.md §3.4・§4.3）。400・409 などは ApiError で投げる
export async function submitOnboarding(body: OnboardingRequest): Promise<void> {
  await sendJson("POST", "/api/me/onboarding", body);
}

// API-001。応答の url の送り先が Google のときだけ移る（よそのサイトに移されないように。§4.6 SCR-01）
export async function startGoogleSignIn(): Promise<void> {
  const response = await sendJson("POST", "/api/auth/sign-in/social", {
    provider: "google",
  });
  const url = readField(await response.json(), "url");
  if (typeof url !== "string" || !URL.canParse(url) || new URL(url).origin !== GOOGLE_AUTH_ORIGIN) {
    throw new Error("Unexpected sign-in URL");
  }
  assignLocation(url);
}

// API-003。4xx を成功として扱うかは画面が決める（§3.5 の 3）
export async function signOut(): Promise<void> {
  await sendJson("POST", "/api/auth/sign-out", {});
}

// ---- 釣り場・釣果・通報・運営者（詳細設計 features.md §2.1 #27・§4.4〜4.6）----
// 2xx 以外は、どれも ApiError で投げる（画面は handleApiError と §4.8 の文言で扱う。§4.7.1）

// API-030 GET /api/spots
export function fetchSpots(): Promise<SpotListResponse> {
  return getJson("/api/spots");
}

// API-032 GET /api/spots/:id
export async function fetchSpot(id: string): Promise<SpotDetailResponse> {
  return getJson(`/api/spots/${segment(id)}`);
}

// API-031 POST /api/spots（201）
export async function createSpot(body: CreateSpotRequest): Promise<CreatedResponse> {
  const response = await sendJson("POST", "/api/spots", body);
  return (await response.json()) as CreatedResponse;
}

// API-033 PATCH /api/spots/:id
export async function updateSpot(id: string, body: UpdateSpotRequest): Promise<UpdateSpotResponse> {
  const response = await sendJson("PATCH", `/api/spots/${segment(id)}`, body);
  return (await response.json()) as UpdateSpotResponse;
}

// API-034 GET /api/spots/:id/changes?cursor=（cursor は前の応答の nextCursor をそのまま渡す）
export async function fetchSpotChanges(
  id: string,
  cursor?: string | null,
): Promise<SpotChangesResponse> {
  return getJson(withQuery(`/api/spots/${segment(id)}/changes`, { cursor }));
}

// API-020 GET /api/catches?cursor=&spotId=
export function fetchCatches(
  params: { cursor?: string | null; spotId?: string | null } = {},
): Promise<CatchListResponse> {
  return getJson(withQuery("/api/catches", { cursor: params.cursor, spotId: params.spotId }));
}

// API-021 POST /api/catches（201）
export async function createCatch(body: CreateCatchRequest): Promise<CreatedResponse> {
  const response = await sendJson("POST", "/api/catches", body);
  return (await response.json()) as CreatedResponse;
}

// API-023 DELETE /api/catches/:id（本文なし。Content-Type は付ける）
export async function deleteCatch(id: string): Promise<void> {
  await sendJson("DELETE", `/api/catches/${segment(id)}`);
}

// API-050 POST /api/reports（201。通報の ID は返らない）
export async function createReport(body: CreateReportRequest): Promise<void> {
  await sendJson("POST", "/api/reports", body);
}

// API-060 GET /api/admin/reports?cursor=（運営者だけ）
export function fetchAdminReports(cursor?: string | null): Promise<AdminReportsResponse> {
  return getJson(withQuery("/api/admin/reports", { cursor }));
}

// API-062 PATCH /api/admin/catches/:id/visibility（運営者だけ）
export async function setCatchVisibility(id: string, hidden: boolean): Promise<void> {
  const body: VisibilityRequest = { hidden };
  await sendJson("PATCH", `/api/admin/catches/${segment(id)}/visibility`, body);
}

// API-063 PATCH /api/admin/spots/:id/visibility（運営者だけ）
export async function setSpotVisibility(id: string, hidden: boolean): Promise<void> {
  const body: VisibilityRequest = { hidden };
  await sendJson("PATCH", `/api/admin/spots/${segment(id)}/visibility`, body);
}
