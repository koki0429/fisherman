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
