import { defineMiddleware } from "hono/handler";
import { errorResponse } from "../errors";

// 書き込みの元の確認（詳細設計 auth.md §2.1 #10・§4.1。NFR-002）。
// GET・HEAD 以外の要求で、Origin が自分のサイトの origin と完全に一致し、
// Content-Type が application/json であることを確かめる。

// `;` より前を取り出し、前後の空白を取って小文字にした値が application/json と完全に一致するか。
// ヘッダーがない（undefined）ときは false。
export function isJsonContentType(value: string | undefined): boolean {
  if (value === undefined) {
    return false;
  }
  const end = value.indexOf(";");
  const mediaType = end === -1 ? value : value.slice(0, end);
  return mediaType.trim().toLowerCase() === "application/json";
}

// 順番: ① GET・HEAD なら何も確かめずに次に渡す → ② Origin（403 forbidden）→ ③ Content-Type（415 invalid_input）
export const checkWriteOrigin = defineMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD") {
    await next();
    return;
  }
  if (c.req.header("Origin") !== new URL(c.env.BETTER_AUTH_URL).origin) {
    return errorResponse(c, 403, "forbidden");
  }
  if (!isJsonContentType(c.req.header("Content-Type"))) {
    return errorResponse(c, 415, "invalid_input");
  }
  await next();
});
