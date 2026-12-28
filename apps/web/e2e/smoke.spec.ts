import { expect, test } from "@playwright/test";

test("loads the page and shows a healthy API", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "fisherman" })).toBeVisible();
  const status = page.getByTestId("health-status");
  await expect(status).toHaveAttribute("data-state", "ok");
  await expect(status).toHaveText("正常");
});

test("the DB health endpoint answers from local D1", async ({ request }) => {
  const response = await request.get("/api/health/db");

  expect(response.status()).toBe(200);
  const body: unknown = await response.json();
  expect(body).toMatchObject({ status: "ok", appMetaRows: expect.any(Number) });
});
