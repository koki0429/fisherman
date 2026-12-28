import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { errorResponse } from "../errors";

// /api/* の要求の本文の大きさの上限（詳細設計 auth.md §4.8、features.md §2.4）。
// 既定は 1KB（auth.md の API と、本文の小さい API）。本文の大きい API だけ広げる。
// 超えたら 413 invalid_input（中身を読まずに止める。Content-Length がないときは読みながら数える）。
export const MAX_REQUEST_BODY_BYTES = 1024;

interface BodyLimit {
  maxSize: number;
  limiter: MiddlewareHandler;
}

interface BodyRule extends BodyLimit {
  method: string;
  matches: (path: string) => boolean;
}

// 上限ごとの bodyLimit は、モジュールを読んだときに 1 回だけ作る（要求ごとに作らない。§2.4）
function limitOf(maxSize: number): BodyLimit {
  return {
    maxSize,
    limiter: bodyLimit({ maxSize, onError: (c) => errorResponse(c, 413, "invalid_input") }),
  };
}

// PATCH /api/spots/:id（ID の形は見ない。形の違う ID はあとで 404）
const SPOT_PATH = /^\/api\/spots\/[^/]+$/u;

const RULES: readonly BodyRule[] = [
  // API-021
  { method: "POST", matches: (path) => path === "/api/catches", ...limitOf(8192) },
  // API-033
  { method: "PATCH", matches: (path) => SPOT_PATH.test(path), ...limitOf(16384) },
  // API-050
  { method: "POST", matches: (path) => path === "/api/reports", ...limitOf(4096) },
];

// そのほか（API-031・API-023・API-062・API-063 と、auth.md の API）
const DEFAULT_LIMIT = limitOf(MAX_REQUEST_BODY_BYTES);

function findLimit(method: string, path: string): BodyLimit {
  return RULES.find((r) => r.method === method && r.matches(path)) ?? DEFAULT_LIMIT;
}

// メソッドと /api を含むパスから、上限のバイト数を返す
export function maxBodyBytes(method: string, path: string): number {
  return findLimit(method, path).maxSize;
}

export const limitBody: MiddlewareHandler = (c, next) =>
  findLimit(c.req.method, c.req.path).limiter(c, next);
