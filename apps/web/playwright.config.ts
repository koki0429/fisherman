import { defineConfig, devices } from "@playwright/test";

const port = 5173;
const baseURL = `http://localhost:${port}`;

// E2E のスモークテスト。開発サーバー（ローカル D1）を起動してブラウザで確認する。
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  // スマホの画面の大きさ（NFR-007。詳細設計 features.md §2.1 #48）。地図の E2E は WebGL を使う（要確認 C-F03）
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `pnpm run db:migrate:local && pnpm exec vite dev --port ${port} --strictPort`,
    // /api/health はログインが必要（401）になったので、画面の / の 200 で起動を待つ（詳細設計 auth.md §2.1 #38）
    url: `${baseURL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
