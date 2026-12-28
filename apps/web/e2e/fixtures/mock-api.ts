import { expect, type Page, type Route } from "@playwright/test";

// E2E の API の偽物の共通の仕組み（詳細設計 features.md §2.1 #63・§6.3。CX-1）。
// 画面の API を page.route で偽物の応答に置き換え、本物のブラウザで画面の動きを確かめる（アプリに抜け道は作らない）。
//
// 使い方:
//   let api: MockApi;
//   test.beforeEach(async ({ page }) => { api = await mockApi(page); });
//   test.afterEach(() => { expectNoUnexpectedApiCalls(api); });
//   await api.json("GET", "/api/me", meResponse);
//
// 偽物の応答の本文は shared/api.ts の型の変数で作って渡す（例: const me: MeResponse = {...}。型が変われば E2E の型チェックで気づく）。

export type HttpMethod = "GET" | "POST" | "PATCH" | "DELETE";

export interface MockApi {
  // method と path が一致する要求に、status（既定は 200）と JSON の本文を返す。
  // path は "/api/spots" のようなパス。"?" を含めると、クエリまで一致するものだけに返す。
  // 同じ要求に 2 つ以上の偽物を決めたときは、後に決めたものを使う（Playwright の route の決まり）
  json(method: HttpMethod, path: string, body: unknown, status?: number): Promise<void>;
  // 偽物を決めていない API の要求（"GET /api/spots" の形）。止めた順に入る
  readonly unexpected: string[];
}

// /api/ の下の要求か（/api そのものと、/apiary などは含めない）
function isApiUrl(url: URL): boolean {
  return url.pathname.startsWith("/api/");
}

// 要求の URL が path に一致するか（path に "?" があればクエリまで比べる）
function matchesPath(url: URL, path: string): boolean {
  return path.includes("?") ? `${url.pathname}${url.search}` === path : url.pathname === path;
}

// 最初に /api/ の下のすべての要求を受ける route を登録し、偽物を決めていない要求を記録して止める（route.abort()）。
// 各テストの偽物の route は、そのあとに json() で登録する（Playwright は後に登録した route を先に使う）。
export async function mockApi(page: Page): Promise<MockApi> {
  const unexpected: string[] = [];

  await page.route(isApiUrl, async (route: Route) => {
    const request = route.request();
    unexpected.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort();
  });

  return {
    unexpected,
    async json(method: HttpMethod, path: string, body: unknown, status = 200) {
      await page.route(
        (url) => isApiUrl(url) && matchesPath(url, path),
        async (route: Route) => {
          if (route.request().method() !== method) {
            // メソッドが違えば、先に登録した route（最後は「偽物を決めていない要求」）に回す
            await route.fallback();
            return;
          }
          await route.fulfill({ status, json: body });
        },
      );
    },
  };
}

// 各テストの終わり（afterEach）に呼ぶ。偽物を決めていない API の要求が 1 件でもあれば、テストを失敗にする
// （画面が想定していない API を呼んだことや、偽物の書き漏れを見逃さないため。§6.3）
export function expectNoUnexpectedApiCalls(api: MockApi): void {
  expect(api.unexpected, "偽物を決めていない API の要求").toEqual([]);
}
