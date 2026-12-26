import { defineConfig } from "drizzle-kit";

// マイグレーションの SQL を生成するための設定（`pnpm db:generate`）。
// 適用は `wrangler d1 migrations apply DB --local`（`pnpm db:migrate:local`）で行う。
export default defineConfig({
  dialect: "sqlite",
  schema: "./worker/db/schema.ts",
  out: "./migrations",
});
