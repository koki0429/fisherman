import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { OkResponse } from "../../shared/api";
import { validateCreateReport } from "../../shared/validation/report";
import { errorResponse } from "../errors";
import { newId } from "../lib/ids";
import { readJsonObject } from "../lib/json-body";
import type { AppEnv } from "../middleware/session";

// API-050 POST /api/reports（詳細設計 features.md §2.1 #21・§3.5・§4.2.5・§4.6.4。FR-030）。
// ①〜④ は app.ts のミドルウェアで済んでいる。D1 のエラーは受け止めず app.onError に任せる（§2.5）。
// 応答には通報の ID も通報したメンバーの情報も入れない（NFR-002 (4)。名前は運営者の API-060 だけ）。
export const reportRoutes = new Hono<AppEnv>();

reportRoutes.post("/", async (c) => {
  const body = await readJsonObject(c);
  const input = validateCreateReport(body);
  if (!input.ok) {
    // 理由は応答に入れない（§4.2.3 の注と同じ）
    return errorResponse(c, 400, "invalid_input");
  }
  const { targetType, targetId, reason, memo } = input.value;
  const id = newId();
  const now = Date.now();
  const reporterId = c.var.member.id;

  // 対象が「あって、表示中」のときだけ行を作る 1 回の SQL（§2.5。読んでから書く 2 回にしない）。
  // 釣果への通報は、釣果そのものと、その釣り場の両方が表示中のときだけ。値は分けて渡す（基本設計 §7.2）
  const statement =
    targetType === "catch"
      ? sql`INSERT INTO report (id, target_type, target_id, spot_id, reason, memo, status, reporter_id, created_at)
          SELECT ${id}, 'catch', c.id, c.spot_id, ${reason}, ${memo}, 'open', ${reporterId}, ${now}
          FROM catch_post c JOIN spot s ON s.id = c.spot_id
          WHERE c.id = ${targetId} AND c.hidden_at IS NULL AND s.hidden_at IS NULL`
      : sql`INSERT INTO report (id, target_type, target_id, spot_id, reason, memo, status, reporter_id, created_at)
          SELECT ${id}, 'spot', s.id, s.id, ${reason}, ${memo}, 'open', ${reporterId}, ${now}
          FROM spot s
          WHERE s.id = ${targetId} AND s.hidden_at IS NULL`;
  const result = await drizzle(c.env.DB).run(statement);
  if (result.meta.changes === 0) {
    // ない・非表示・消された対象（本文の ID なので 404 ではなく 400。§2.3）
    return errorResponse(c, 400, "invalid_input");
  }
  return c.json<OkResponse>({ status: "ok" }, 201);
});
