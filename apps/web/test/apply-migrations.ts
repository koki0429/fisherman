import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// 各テストファイルの実行前に、ローカルの D1 にマイグレーションを適用する
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
