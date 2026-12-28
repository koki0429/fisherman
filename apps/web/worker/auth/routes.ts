import { Hono } from "hono";
import { AUTH_CALLBACK_PATH, AUTH_ERROR_PATH } from "../../shared/auth";
import { errorResponse } from "../errors";
import { limitBody } from "../middleware/body-limit";
import { checkWriteOrigin } from "../middleware/write-origin";
import { getAuth } from "./config";

// /api/auth/* の受け口（詳細設計 auth.md §2.1 #8・§2.6）。
// 外から Better Auth に届くのは 3 本だけ。メソッドとパスの組が一致しないものは 404。

// API-001 で Better Auth に渡す、決まった本文。送られてきた scopes・idToken・callbackURL などは渡さない。
const SIGN_IN_BODY = JSON.stringify({
  provider: "google",
  callbackURL: AUTH_CALLBACK_PATH,
  errorCallbackURL: AUTH_ERROR_PATH,
});

function isGoogleSignInBody(body: unknown): boolean {
  return (
    typeof body === "object" && body !== null && "provider" in body && body.provider === "google"
  );
}

export const authRoutes = new Hono<{ Bindings: Env }>();

// API-001: 書き込みの元の確認 → 本文の大きさ（413。§4.8）→ 本文の確認 → 決まった本文に置き換えて渡す
authRoutes.post("/sign-in/social", checkWriteOrigin, limitBody, async (c) => {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return errorResponse(c, 400, "invalid_input");
  }
  if (!isGoogleSignInBody(body)) {
    return errorResponse(c, 400, "invalid_input");
  }
  // 本文の長さが変わるので、元の Content-Length は渡さない
  const headers = new Headers(c.req.raw.headers);
  headers.delete("Content-Length");
  const request = new Request(c.req.url, { method: "POST", headers, body: SIGN_IN_BODY });
  return getAuth(c.env).handler(request);
});

// API-002: Google からの戻り。そのまま渡す
authRoutes.get("/callback/google", (c) => getAuth(c.env).handler(c.req.raw));

// API-003: 書き込みの元の確認 → 本文の大きさ（413。§4.8）→ そのまま渡す
authRoutes.post("/sign-out", checkWriteOrigin, limitBody, (c) => getAuth(c.env).handler(c.req.raw));

// ほかのすべては 404（親の 404 まで落とさない。§2.6）
authRoutes.all("*", (c) => errorResponse(c, 404, "not_found"));
