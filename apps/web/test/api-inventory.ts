// /api/auth/* 以外の API の一覧（詳細設計 features.md §2.1 #24。CX-1）。
// worker/api-matrix.test.ts（UT-FT-010〜015）がこの表のすべての行で確かめる。
// API を足したら、ここに行を足す（足し忘れると UT-FT-010 が失敗する）。F3〜F5 で行を足す。

export interface ApiEntry {
  // 基本設計の API の番号
  id: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  // app.routes のパス（:id などはそのまま）
  route: string;
  // 呼ぶときのパス（例の ID を入れたもの）
  path: string;
  // 運営者だけの API（/api/admin/*）
  admin: boolean;
  // 同意前でも呼べる（API-010・011 だけ。auth.md §3.2 の ④）
  beforeOnboarding: boolean;
  // 本書のテーブル（spot・catch_post・spot_change・report・rate_limit）を読み書きするか（UT-FT-014）
  usesFeatureTables: boolean;
  // 書き込みの API で送る本文（その API の入力の規則に合う値）。GET は undefined
  body?: unknown;
}

// 例の ID（パスの :id に入れる。D1 にない ID なので、本書のテーブルを読んだあと 404 などになる）
const EXAMPLE_ID = "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f";

// API-033 の入力の規則に合う本文（2 組とも未確認）
const UNKNOWN_INFO = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
};

export const API_INVENTORY: readonly ApiEntry[] = [
  {
    id: "API-010",
    method: "GET",
    route: "/api/me",
    path: "/api/me",
    admin: false,
    beforeOnboarding: true,
    usesFeatureTables: false,
  },
  {
    id: "API-011",
    method: "POST",
    route: "/api/me/onboarding",
    path: "/api/me/onboarding",
    admin: false,
    beforeOnboarding: true,
    usesFeatureTables: false,
    body: { acceptTerms: true, displayName: "太郎" },
  },
  {
    id: "API-090",
    method: "GET",
    route: "/api/health",
    path: "/api/health",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: false,
  },
  {
    id: "API-091",
    method: "GET",
    route: "/api/health/db",
    path: "/api/health/db",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: false,
  },
  // 釣り場の API（PR-F3。features.md §4.4）
  {
    id: "API-030",
    method: "GET",
    route: "/api/spots",
    path: "/api/spots",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  {
    id: "API-031",
    method: "POST",
    route: "/api/spots",
    path: "/api/spots",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: { name: "Moalboal の桟橋", lat: 9.9426, lng: 123.3962 },
  },
  {
    id: "API-032",
    method: "GET",
    route: "/api/spots/:id",
    path: `/api/spots/${EXAMPLE_ID}`,
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  {
    id: "API-033",
    method: "PATCH",
    route: "/api/spots/:id",
    path: `/api/spots/${EXAMPLE_ID}`,
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: { version: 0, fee: UNKNOWN_INFO, fishing: UNKNOWN_INFO, note: null },
  },
  {
    id: "API-034",
    method: "GET",
    route: "/api/spots/:id/changes",
    path: `/api/spots/${EXAMPLE_ID}/changes`,
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  // 釣果の API（PR-F4）。path の ID は例の値（行はない。①〜④ の確かめで止まる・偽物の D1 で失敗する）
  {
    id: "API-020",
    method: "GET",
    route: "/api/catches",
    path: "/api/catches",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  {
    id: "API-021",
    method: "POST",
    route: "/api/catches",
    path: "/api/catches",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: {
      spotId: "0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f",
      caughtOn: "2026-12-01",
      species: "アジ",
      sizeText: "25cm",
      count: 3,
      body: "朝まずめに釣れた",
    },
  },
  {
    id: "API-023",
    method: "DELETE",
    route: "/api/catches/:id",
    path: "/api/catches/0b6f5c1e-8a2d-4c3b-9e7f-1a2b3c4d5e6f",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  // F5（features.md §4.6.4〜4.6.6）
  {
    id: "API-050",
    method: "POST",
    route: "/api/reports",
    path: "/api/reports",
    admin: false,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: {
      targetType: "catch",
      targetId: "00000000-0000-4000-8000-000000000050",
      reason: "illegal",
      memo: null,
    },
  },
  {
    id: "API-060",
    method: "GET",
    route: "/api/admin/reports",
    path: "/api/admin/reports",
    admin: true,
    beforeOnboarding: false,
    usesFeatureTables: true,
  },
  {
    id: "API-062",
    method: "PATCH",
    route: "/api/admin/catches/:id/visibility",
    path: "/api/admin/catches/00000000-0000-4000-8000-000000000062/visibility",
    admin: true,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: { hidden: true },
  },
  {
    id: "API-063",
    method: "PATCH",
    route: "/api/admin/spots/:id/visibility",
    path: "/api/admin/spots/00000000-0000-4000-8000-000000000063/visibility",
    admin: true,
    beforeOnboarding: false,
    usesFeatureTables: true,
    body: { hidden: true },
  },
];

// 書き込みの API か（GET 以外）
export function isWrite(entry: ApiEntry): boolean {
  return entry.method !== "GET";
}
