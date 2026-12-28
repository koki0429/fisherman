import { expect, test } from "@playwright/test";

// E2E のスモークテスト（詳細設計 auth.md §6.3）。ログインしていない状態で確かめられる範囲だけ。
// 動かす前に apps/web/.dev.vars.example を .dev.vars に写しておく（秘密の値が未設定だと /api/* が 500 になる）。

test("/ が 200 で返る", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "fisherman" })).toBeVisible();
});

// E2E-AU-02: ログインしていなければ /api/health・/api/health/db は 401
// （ログインしたあとの /api/health/db の 200 は、ログインした状態の E2E（U-05）で確かめる）
for (const path of ["/api/health", "/api/health/db"]) {
  test(`E2E-AU-02: ログインなしの ${path} は 401`, async ({ request }) => {
    const response = await request.get(path);

    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({ status: "error", code: "unauthorized" });
  });
}
