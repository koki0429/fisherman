import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ErrorCode, ErrorResponse } from "../shared/api";

// エラーの応答を 1 か所で作る（詳細設計 auth.md §2.1 #15。基本設計 §4.2 の形 { status, code }）。
// 中身（例外の文など）は応答に入れない。
export function errorResponse(c: Context, status: ContentfulStatusCode, code: ErrorCode): Response {
  return c.json<ErrorResponse>({ status: "error", code }, status);
}

// 各ルートで受け止めていない例外（① の getSession が D1 のエラーで投げた例外など）を受ける（app.onError。§3.3 の 8）。
// 500 internal を返す。ログは決まった文だけ（例外の本文・スタック・要求の URL・メールアドレスは出さない。HNS-043 (6)）。
export function handleUnexpectedError(_error: Error, c: Context): Response {
  console.error("unexpected error");
  return errorResponse(c, 500, "internal");
}
