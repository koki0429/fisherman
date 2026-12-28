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
];

// 書き込みの API か（GET 以外）
export function isWrite(entry: ApiEntry): boolean {
  return entry.method !== "GET";
}
