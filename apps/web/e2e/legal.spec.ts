import { expect, test } from "@playwright/test";

// E2E-FT-06（詳細設計 features.md §2.1 #59・§6.3）: FR-042 の受入基準。
// ログインなしで SCR-01 から、利用規約（SCR-12）・プライバシーポリシー（SCR-13）を開ける。
// 公開のページなので、API の偽物は使わず本物の Worker に送る（§6.3）。

for (const [linkName, path, firstSection] of [
  ["利用規約", "/terms", "1. この規約について"],
  ["プライバシーポリシー", "/privacy", "1. 取得する情報"],
] as const) {
  test(`E2E-FT-06: ログインなしで /login から${linkName}を開ける`, async ({ page }) => {
    await page.goto("/login");

    await page.getByRole("link", { name: linkName }).click();

    await expect(page).toHaveURL(new RegExp(`${path}$`, "u"));
    await expect(page.getByRole("heading", { level: 1, name: linkName })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: firstSection })).toBeVisible();
    await expect(page.getByText("制定日: 2026-12-31")).toBeVisible();
  });
}
