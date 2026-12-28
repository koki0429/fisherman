import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";
import { alias } from "drizzle-orm/sqlite-core";
import { type Context, Hono } from "hono";
import type {
  AdminReportItem,
  AdminReportsResponse,
  OkResponse,
  ReportTargetState,
} from "../../shared/api";
import { isPlainObject } from "../../shared/validation/fields";
import { catchPost, report, spot, user } from "../db/schema";
import { errorResponse } from "../errors";
import { type Cursor, decodeCursor, encodeCursor } from "../lib/cursor";
import { isUuid } from "../lib/ids";
import { readJsonObject } from "../lib/json-body";
import type { AppEnv } from "../middleware/session";

// 運営者の API（詳細設計 features.md §2.1 #22・§3.5・§4.6.5・§4.6.6。FR-030・FR-032）。
// ⑤ 運営者か（requireAdmin）は app.ts の app.use("/admin/*", requireAdmin) で済んでいるので、ここには付けない。
// D1 のエラーは受け止めず app.onError に任せる（§2.5）。
export const adminRoutes = new Hono<AppEnv>();

// API-060 の 1 ページの件数（§4.1）
export const REPORTS_PAGE_SIZE = 20;

const reporter = alias(user, "reporter");
const author = alias(user, "author");

// API-060 の一覧の問い合わせ（UT-FT-007 で toSQL() の SQL に EXPLAIN QUERY PLAN をかけるため、書き出す）。
// 新しい順（created_at・id の大きい順）に、次のページがあるかを知るため 1 件多く読む（§4.1）。
// 釣果への通報だけ catch_post を左結合する（行がなければ消された釣果）。釣り場は report.spot_id で必ずある
export function adminReportsQuery(db: DrizzleD1Database, cursor: Cursor | null) {
  return db
    .select({
      id: report.id,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      memo: report.memo,
      status: report.status,
      createdAt: report.createdAt,
      reporterName: reporter.displayName,
      spotId: spot.id,
      spotName: spot.name,
      spotHiddenAt: spot.hiddenAt,
      catchId: catchPost.id,
      catchHiddenAt: catchPost.hiddenAt,
      caughtOn: catchPost.caughtOn,
      species: catchPost.species,
      body: catchPost.body,
      authorName: author.displayName,
    })
    .from(report)
    .innerJoin(spot, eq(spot.id, report.spotId))
    .leftJoin(catchPost, and(eq(report.targetType, "catch"), eq(catchPost.id, report.targetId)))
    .leftJoin(reporter, eq(reporter.id, report.reporterId))
    .leftJoin(author, eq(author.id, catchPost.userId))
    .where(
      cursor === null
        ? undefined
        : sql`(${report.createdAt}, ${report.id}) < (${cursor.at}, ${cursor.id})`,
    )
    .orderBy(desc(report.createdAt), desc(report.id))
    .limit(REPORTS_PAGE_SIZE + 1);
}

type AdminReportRow = Awaited<ReturnType<typeof adminReportsQuery>>[number];

// 対象そのものの状態（§4.6.5）。釣果への通報は、行がなければ deleted、釣果そのものが非表示なら hidden
function targetStateOf(row: AdminReportRow): ReportTargetState {
  if (row.targetType === "catch") {
    if (row.catchId === null) {
      return "deleted";
    }
    return row.catchHiddenAt === null ? "visible" : "hidden";
  }
  return row.spotHiddenAt === null ? "visible" : "hidden";
}

function toItem(row: AdminReportRow): AdminReportItem {
  return {
    id: row.id,
    targetType: row.targetType,
    targetId: row.targetId,
    targetState: targetStateOf(row),
    spotHidden: row.spotHiddenAt !== null,
    spot: { id: row.spotId, name: row.spotName },
    // 釣果への通報で、行があるときだけ（caughtOn は NOT NULL の列なので、行があれば null でない）
    catch:
      row.caughtOn === null
        ? null
        : {
            caughtOn: row.caughtOn,
            species: row.species,
            body: row.body,
            authorName: row.authorName,
          },
    reason: row.reason,
    memo: row.memo,
    status: row.status,
    // 通報したメンバーの表示名（NFR-002 (4)。この API は運営者だけ）。退会したメンバーは null
    reporterName: row.reporterName,
    createdAt: row.createdAt.getTime(),
  };
}

// API-060 GET /api/admin/reports?cursor=
adminRoutes.get("/reports", async (c) => {
  const cursorText = c.req.query("cursor");
  const cursor = cursorText === undefined ? null : decodeCursor(cursorText);
  if (cursorText !== undefined && cursor === null) {
    return errorResponse(c, 400, "invalid_input");
  }
  const rows = await adminReportsQuery(drizzle(c.env.DB), cursor);
  const page = rows.slice(0, REPORTS_PAGE_SIZE);
  const last = page.at(-1);
  const nextCursor =
    rows.length > REPORTS_PAGE_SIZE && last !== undefined
      ? encodeCursor(last.createdAt.getTime(), last.id)
      : null;
  return c.json<AdminReportsResponse>({ status: "ok", reports: page.map(toItem), nextCursor });
});

// 非表示にできるテーブル（釣果・釣り場）
type HideableTable = typeof catchPost | typeof spot;

// API-062・063 の共通の処理（§4.2.6・§4.6.6）。確かめる順番は、本文の規則（400）→ パスの ID の形（404。D1 を読まない）→ 更新。
// updated_at は変えない（§2.2。編集中の version を無効にしない）。釣り場を非表示にしても、その釣り場の釣果の hidden_at は変えない
async function changeVisibility(
  c: Context<AppEnv, "/:kind/:id/visibility">,
  table: HideableTable,
): Promise<Response> {
  const body = await readJsonObject(c);
  const hidden = isPlainObject(body) ? body.hidden : undefined;
  if (typeof hidden !== "boolean") {
    // 真偽値だけ（"true"・1・項目なしは不可）
    return errorResponse(c, 400, "invalid_input");
  }
  const id = c.req.param("id");
  if (!isUuid(id)) {
    return errorResponse(c, 404, "not_found");
  }
  const db = drizzle(c.env.DB);
  // 今の状態と違うときだけ変える（同じ要求を 2 回送っても結果は同じ）
  const result = hidden
    ? await db
        .update(table)
        .set({ hiddenAt: new Date(), hiddenBy: c.var.member.id })
        .where(and(eq(table.id, id), isNull(table.hiddenAt)))
        .run()
    : await db
        .update(table)
        .set({ hiddenAt: null, hiddenBy: null })
        .where(and(eq(table.id, id), isNotNull(table.hiddenAt)))
        .run();
  if (result.meta.changes === 0) {
    // 行があれば、すでにその状態なので 200。なければ 404
    const existing = await db.select({ id: table.id }).from(table).where(eq(table.id, id)).get();
    if (existing === undefined) {
      return errorResponse(c, 404, "not_found");
    }
  }
  return c.json<OkResponse>({ status: "ok" });
}

// API-062 PATCH /api/admin/catches/:id/visibility
adminRoutes.patch("/catches/:id/visibility", (c) => changeVisibility(c, catchPost));

// API-063 PATCH /api/admin/spots/:id/visibility
adminRoutes.patch("/spots/:id/visibility", (c) => changeVisibility(c, spot));
