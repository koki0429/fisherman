import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// 画面（React）の UT。jsdom 上で実行する。
export default defineConfig({
  plugins: [react()],
  test: {
    name: "client",
    environment: "jsdom",
    // shared/ のテストもここで動かす（詳細設計 auth.md §2.1 #36）
    include: ["src/**/*.test.{ts,tsx}", "shared/**/*.test.ts"],
    setupFiles: ["./src/test-setup.ts"],
    restoreMocks: true,
    coverage: {
      provider: "istanbul",
      reportsDirectory: "./coverage/client",
      reporter: [["text", { skipFull: false }], "json-summary", "html"],
      // shared/ は画面と API の両方で使うため、ここで計測する（型だけのファイルは対象 0 件になる）
      include: ["src/**/*.{ts,tsx}", "shared/**/*.ts"],
      // CX-1（テストのファイル）
      exclude: ["src/**/*.test.{ts,tsx}", "shared/**/*.test.ts", "src/test-setup.ts"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
