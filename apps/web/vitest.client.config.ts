import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// 画面（React）の UT。jsdom 上で実行する。
export default defineConfig({
  plugins: [react()],
  test: {
    name: "client",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test-setup.ts"],
    restoreMocks: true,
    coverage: {
      provider: "istanbul",
      reportsDirectory: "./coverage/client",
      reporter: [["text", { skipFull: false }], "json-summary", "html"],
      // shared/ は画面と API の両方で使うため、ここで計測する（型だけのファイルは対象 0 件になる）
      include: ["src/**/*.{ts,tsx}", "shared/**/*.ts"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test-setup.ts"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
