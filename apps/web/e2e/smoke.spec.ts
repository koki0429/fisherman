import { expect, test } from "@playwright/test";

// E2E のスモークテスト（詳細設計 auth.md §6.3）。ログインしていない状態で確かめられる範囲だけ。
// 動かす前に apps/web/.dev.vars.example を .dev.vars に写しておく（秘密の値が未設定だと /api/* が 500 になる）。

test("/ が 200 で返る", async ({ page }) => {
  const response = await page.goto("/");

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "fisherman" })).toBeVisible();
});

// E2E-AU-01: ログインしていないと / から SCR-01 に移る。データの部品は出ない
test("E2E-AU-01: ログインなしで / を開くと /login に移る", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Google でログイン" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "タイムライン" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "ログアウト" })).toHaveCount(0);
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

// E2E-AU-03: SCR-02 は決まった文言だけを出し、URL の error の値は出さない
test("E2E-AU-03: /not-invited に決まった文言が出る", async ({ page }) => {
  await page.goto("/not-invited?error=unable_to_create_session");

  await expect(page.getByRole("heading", { name: "招待されていません" })).toBeVisible();
  await expect(
    page.getByText(
      "招待されたメールアドレスの Google アカウントでログインしてください。うまくいかないときは、時間をおいてもう一度お試しください。",
    ),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "ログイン画面に戻る" })).toHaveAttribute(
    "href",
    "/login",
  );
  await expect(page.locator("body")).not.toContainText("unable_to_create_session");
});
