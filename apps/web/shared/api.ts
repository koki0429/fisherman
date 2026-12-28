import type {
  FeeStatus,
  FishingStatus,
  InfoSource,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  SpotChangeRecordField,
} from "./domain";

// API のレスポンス型（Worker と画面で共有する）
export interface HealthResponse {
  status: "ok";
}

// エラーの記号（詳細設計 auth.md §4.5。rate_limited は features.md §4.5 の U-12）。応答の形は ErrorResponse（基本設計 §4.2）。
export type ErrorCode =
  | "unauthorized"
  | "forbidden"
  | "onboarding_required"
  | "not_found"
  | "conflict"
  | "invalid_input"
  | "rate_limited"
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

// ---- 釣り場・釣果・通報・運営者（詳細設計 features.md §4.4〜4.6）----
// 日時は UNIX 時刻のミリ秒の数値。名前は表示名で、退会したメンバーは null（§4.1）。
// メールアドレスと利用者の ID は入れない（§2.5）。

// 作った・変えたときの共通の応答
export interface OkResponse {
  status: "ok";
}

// API-021・API-031 の応答 201
export interface CreatedResponse {
  status: "ok";
  id: string;
}

// API-030 の 1 件（地図と選択肢に要るものだけ）
export interface SpotSummary {
  id: string;
  name: string;
  lat: number;
  lng: number;
  fishingStatus: FishingStatus;
  // 運営者以外には常に false
  hidden: boolean;
}

// API-030 GET /api/spots
export interface SpotListResponse {
  status: "ok";
  spots: SpotSummary[];
}

// 料金・釣りの可否のどちらか 1 組（API-032 の fee・fishing）
export interface SpotInfo<S extends string> {
  status: S;
  note: string | null;
  source: InfoSource | null;
  sourceNote: string | null;
  sourceUrl: string | null;
  // YYYY-MM-DD
  checkedOn: string | null;
  updatedByName: string | null;
}

// API-032 GET /api/spots/:id
export interface SpotDetailResponse {
  status: "ok";
  spot: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    createdByName: string | null;
    createdAt: number;
    // updated_at（API-033 に送る。§3.2）
    version: number;
    hidden: boolean;
    fee: SpotInfo<FeeStatus>;
    fishing: SpotInfo<FishingStatus>;
  };
}

// API-031 POST /api/spots の要求（§4.2.2）
export interface CreateSpotRequest {
  name: string;
  lat: number;
  lng: number;
}

// API-033 の要求の 1 組（§4.2.3）
export interface SpotInfoInput<S extends string> {
  status: S;
  note: string | null;
  source: InfoSource | null;
  sourceNote: string | null;
  sourceUrl: string | null;
  checkedOn: string | null;
}

// API-033 PATCH /api/spots/:id の要求（§4.2.3）。2 組を必ず両方送る
export interface UpdateSpotRequest {
  version: number;
  fee: SpotInfoInput<FeeStatus>;
  fishing: SpotInfoInput<FishingStatus>;
  // 変更の備考
  note: string | null;
}

// API-033 の応答 200。変わった項目が 0 なら changed: 0 と今の version
export interface UpdateSpotResponse {
  status: "ok";
  changed: number;
  version: number;
}

// API-034 の 1 件
export interface SpotChangeItem {
  id: string;
  field: SpotChangeRecordField;
  oldValue: string | null;
  newValue: string | null;
  note: string | null;
  changedByName: string | null;
  changedAt: number;
}

// API-034 GET /api/spots/:id/changes?cursor=
export interface SpotChangesResponse {
  status: "ok";
  changes: SpotChangeItem[];
  // 最後のページは null
  nextCursor: string | null;
}

// API-020 の 1 件
export interface CatchItem {
  id: string;
  spot: { id: string; name: string };
  authorName: string | null;
  // YYYY-MM-DD
  caughtOn: string;
  species: string | null;
  sizeText: string | null;
  count: number | null;
  body: string | null;
  createdAt: number;
  // サーバーで比べた結果だけを返す（user_id は入れない）
  isMine: boolean;
  // 釣果そのものが非表示か（運営者以外には常に false）
  hidden: boolean;
  // 釣り場が非表示か（運営者以外には常に false）
  spotHidden: boolean;
}

// API-020 GET /api/catches?cursor=&spotId=
export interface CatchListResponse {
  status: "ok";
  catches: CatchItem[];
  nextCursor: string | null;
}

// API-021 POST /api/catches の要求（§4.2.4）
export interface CreateCatchRequest {
  spotId: string;
  caughtOn: string;
  species: string | null;
  sizeText: string | null;
  count: number | null;
  body: string | null;
}

// API-050 POST /api/reports の要求（§4.2.5）。応答は OkResponse（201）
export interface CreateReportRequest {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  memo: string | null;
}

// 通報の対象そのものの状態（API-060。§4.6.5）
export type ReportTargetState = "visible" | "hidden" | "deleted";

// API-060 の 1 件（運営者だけ）
export interface AdminReportItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  targetState: ReportTargetState;
  // 対象の釣り場が非表示か
  spotHidden: boolean;
  spot: { id: string; name: string };
  // 釣果への通報で、行があるときだけ
  catch: {
    caughtOn: string;
    species: string | null;
    body: string | null;
    authorName: string | null;
  } | null;
  reason: ReportReason;
  memo: string | null;
  status: ReportStatus;
  reporterName: string | null;
  createdAt: number;
}

// API-060 GET /api/admin/reports?cursor=
export interface AdminReportsResponse {
  status: "ok";
  reports: AdminReportItem[];
  nextCursor: string | null;
}

// API-062・API-063 の要求（§4.2.6）。応答は OkResponse
export interface VisibilityRequest {
  hidden: boolean;
}
