// API のレスポンス型（Worker と画面で共有する）
export interface HealthResponse {
  status: "ok";
}

export type DbHealthResponse =
  { status: "ok"; appMetaRows: number } | { status: "error"; message: string };
