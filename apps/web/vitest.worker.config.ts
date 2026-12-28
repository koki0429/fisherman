import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// テストの前にマイグレーションを適用するため、内容を読み込んでバインディングで渡す
const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));

// Worker（API）の UT。Workers のランタイム（workerd）の中で実行する。
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // テスト用のバインディング（詳細設計 auth.md §2.1 #35）。秘密の値はダミー、アドレスは @example.com だけ。
        // BETTER_AUTH_URL は https のダミーで上書きする（Cookie の Secure・__Secure- を確かめるため。
        // .test は実在しない予約済みの名前）。http: の場合は UT-AU-051 が別の env で確かめる。
        bindings: {
          TEST_MIGRATIONS: migrations,
          BETTER_AUTH_URL: "https://app.example.test",
          BETTER_AUTH_SECRET: "x".repeat(32),
          GOOGLE_CLIENT_ID: "test-client-id.apps.googleusercontent.com",
          GOOGLE_CLIENT_SECRET: "x".repeat(32),
          ALLOWED_EMAILS: "member@example.com,admin@example.com",
          ADMIN_EMAILS: "admin@example.com",
        },
      },
    }),
  ],
  test: {
    name: "worker",
    include: ["worker/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
    coverage: {
      provider: "istanbul",
      reportsDirectory: "./coverage/worker",
      reporter: [["text", { skipFull: false }], "json-summary", "html"],
      include: ["worker/**/*.ts"],
      exclude: ["worker/**/*.test.ts", "worker/**/*.d.ts"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
