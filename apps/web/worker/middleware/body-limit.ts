import { bodyLimit } from "hono/body-limit";
import { errorResponse } from "../errors";

// /api/* に共通の、要求の本文の大きさの上限（詳細設計 auth.md §4.8。2026-12-28 PM 判断）。
// いまの API の本文は小さい（API-001 は {"provider":"google"}、API-011 は表示名 60 バイトまで）ので 1KB とする。
// 超えたら 413 invalid_input（中身を読まずに止める。Content-Length がないときは読みながら数える）。
export const MAX_REQUEST_BODY_BYTES = 1024;

export const limitBody = bodyLimit({
  maxSize: MAX_REQUEST_BODY_BYTES,
  onError: (c) => errorResponse(c, 413, "invalid_input"),
});
