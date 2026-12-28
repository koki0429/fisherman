import type { Context } from "hono";

// 要求の本文を JSON のオブジェクトとして読む（詳細設計 features.md §2.1 #8）。
// 判定は worker/routes/me.ts の isPlainObject と同じ（me.ts は変えない。§2.1 の注）。

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// 読めない JSON・配列・null・数値などは null（ルートは 400 invalid_input にする）
export async function readJsonObject(c: Context): Promise<Record<string, unknown> | null> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return null;
  }
  return isPlainObject(body) ? body : null;
}
