import { defineMiddleware } from "hono/handler";
import { isAllowedEmail } from "../auth/allowlist";
import { getAuth } from "../auth/config";
import { errorResponse } from "../errors";

// ① セッション → ② 許可アドレス（詳細設計 auth.md §2.1 #11・§3.2。FR-002・FR-003・NFR-002）。
// どちらもだめなら 401 unauthorized。通ったら、セッションの利用者を c.var.member に入れる。

// c.var.member に入れる利用者（Better Auth の getSession の user のうち、API で使う項目）
export interface Member {
  id: string;
  email: string;
  // 同意前は null（B-10）
  displayName: string | null;
  termsAcceptedAt: Date | null;
}

// /api/auth/* 以外の API の Hono の型
export interface AppEnv {
  Bindings: Env;
  Variables: { member: Member };
}

export const requireMember = defineMiddleware<AppEnv>(async (c, next) => {
  // getSession は、期限の延長（B-11）や期限切れの Cookie の削除で Set-Cookie を返す。それを応答に引き継ぐ。
  // D1 のエラーでは例外を投げる（§10.1.1）。ここでは受け止めず、app.onError（500 internal）に任せる
  const { headers, response } = await getAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  });
  for (const cookie of headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true });
  }
  const user = response?.user;
  // ① セッションがない・期限切れ・偽物 → ② メールが確認済みで、いまの許可アドレスにある（判定のたびに env から読む）
  if (user === undefined || !user.emailVerified || !isAllowedEmail(c.env, user.email)) {
    return errorResponse(c, 401, "unauthorized");
  }
  c.set("member", {
    id: user.id,
    email: user.email,
    displayName: user.displayName ?? null,
    termsAcceptedAt: user.termsAcceptedAt ?? null,
  });
  await next();
});
