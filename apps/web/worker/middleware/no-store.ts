import { defineMiddleware } from "hono/handler";

// すべての API の応答に Cache-Control: no-store を付ける（詳細設計 auth.md §2.1 #9。FR-005）。
// ログアウトのあとに、ブラウザやプロキシに残った応答でデータが見えないようにするため。
export const noStore = defineMiddleware(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});
