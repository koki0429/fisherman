import { and, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";
import { Hono } from "hono";
import type { CatchItem, CatchListResponse, CreatedResponse, OkResponse } from "../../shared/api";
import { manilaToday } from "../../shared/date";
import { validateCreateCatch } from "../../shared/validation/catch";
import { catchPost, spot, user } from "../db/schema";
import { errorResponse } from "../errors";
import { type Cursor, decodeCursor, encodeCursor } from "../lib/cursor";
import { isUuid, newId } from "../lib/ids";
import { readJsonObject } from "../lib/json-body";
import { canSeeHidden } from "../lib/viewer";
import type { AppEnv } from "../middleware/session";

// 釣果の API（詳細設計 features.md §2.1 #19・§3.3・§3.4・§4.6.1〜4.6.3）。
// ①〜④ は app.ts のミドルウェアで済んでいる。D1 のエラーは受け止めず、app.onError（500 internal）に任せる（§2.5）。

// 1 ページの件数（§4.1）
export const CATCH_PAGE_SIZE = 20;

export interface CatchListOptions {
  // 運営者か（非表示のものも読む。§2.3）
  seeHidden: boolean;
  // 釣り場ごとの釣果（確かめたあとの ID）
  spotId: string | null;
  cursor: Cursor | null;
}

// API-020 の一覧の問い合わせ。UT-FT-007 で toSQL() の計画（索引を使うか）を確かめるため書き出す。
// 次のページがあるかを知るため 1 件多く読む（§4.1）
export function catchListQuery(db: DrizzleD1Database, options: CatchListOptions) {
  const conditions: SQL[] = [];
  if (options.spotId !== null) {
    conditions.push(eq(catchPost.spotId, options.spotId));
  }
  if (!options.seeHidden) {
    // 運営者以外: 釣果そのものと、その釣り場が表示中（§4.6.1）
    conditions.push(isNull(catchPost.hiddenAt), isNull(spot.hiddenAt));
  }
  if (options.cursor !== null) {
    // 行の値の比べ方で、前のページの最後の (時刻, id) より小さいもの（C-F06）
    conditions.push(
      sql`(${catchPost.createdAt}, ${catchPost.id}) < (${options.cursor.at}, ${options.cursor.id})`,
    );
  }
  return db
    .select({
      id: catchPost.id,
      userId: catchPost.userId,
      spotId: spot.id,
      spotName: spot.name,
      authorName: user.displayName,
      caughtOn: catchPost.caughtOn,
      species: catchPost.species,
      sizeText: catchPost.sizeText,
      count: catchPost.count,
      body: catchPost.body,
      createdAt: catchPost.createdAt,
      hiddenAt: catchPost.hiddenAt,
      spotHiddenAt: spot.hiddenAt,
    })
    .from(catchPost)
    .innerJoin(spot, eq(spot.id, catchPost.spotId))
    .leftJoin(user, eq(user.id, catchPost.userId))
    .where(and(...conditions))
    .orderBy(desc(catchPost.createdAt), desc(catchPost.id))
    .limit(CATCH_PAGE_SIZE + 1);
}

export const catchRoutes = new Hono<AppEnv>();

// API-020: タイムライン（spotId があれば、その釣り場の釣果だけ）
catchRoutes.get("/", async (c) => {
  const member = c.var.member;
  const seeHidden = canSeeHidden(c.env, member);

  const rawCursor = c.req.query("cursor");
  let cursor: Cursor | null = null;
  if (rawCursor !== undefined) {
    cursor = decodeCursor(rawCursor);
    if (cursor === null) {
      return errorResponse(c, 400, "invalid_input");
    }
  }

  const db = drizzle(c.env.DB);
  const rawSpotId = c.req.query("spotId");
  let spotId: string | null = null;
  if (rawSpotId !== undefined) {
    // 形の違う ID は D1 を読まずに 404（§2.3）
    if (!isUuid(rawSpotId)) {
      return errorResponse(c, 404, "not_found");
    }
    // API-032 と同じ条件: あって、運営者以外には表示中
    const spotConditions: SQL[] = [eq(spot.id, rawSpotId)];
    if (!seeHidden) {
      spotConditions.push(isNull(spot.hiddenAt));
    }
    const found = await db
      .select({ id: spot.id })
      .from(spot)
      .where(and(...spotConditions))
      .limit(1);
    if (found.length === 0) {
      return errorResponse(c, 404, "not_found");
    }
    spotId = rawSpotId;
  }

  const rows = await catchListQuery(db, { seeHidden, spotId, cursor });
  const page = rows.slice(0, CATCH_PAGE_SIZE);
  const catches = page.map((row): CatchItem => ({
    id: row.id,
    spot: { id: row.spotId, name: row.spotName },
    authorName: row.authorName,
    caughtOn: row.caughtOn,
    species: row.species,
    sizeText: row.sizeText,
    count: row.count,
    body: row.body,
    createdAt: row.createdAt.getTime(),
    // user_id は応答に入れず、比べた結果だけを返す（§2.5）
    isMine: row.userId === member.id,
    // 運営者以外は、条件で非表示のものを除いているので常に false
    hidden: row.hiddenAt !== null,
    spotHidden: row.spotHiddenAt !== null,
  }));
  const last = page.at(-1);
  const nextCursor =
    rows.length > CATCH_PAGE_SIZE && last !== undefined
      ? encodeCursor(last.createdAt.getTime(), last.id)
      : null;
  return c.json<CatchListResponse>({ status: "ok", catches, nextCursor });
});

// API-021: 釣果の投稿。釣り場が「あって、非表示でない」ときだけ、1 回の SQL で行を作る（§2.5・§4.6.2）
catchRoutes.post("/", async (c) => {
  const body = await readJsonObject(c);
  if (body === null) {
    return errorResponse(c, 400, "invalid_input");
  }
  const result = validateCreateCatch(body, manilaToday(new Date()));
  if (!result.ok) {
    // 理由は応答に入れない（画面が同じ規則で先に確かめる。§4.2）
    return errorResponse(c, 400, "invalid_input");
  }
  const input = result.value;
  const id = newId();
  const now = Date.now();
  // insert().select() は、表の列と同じ順番で選ぶ。SQL の値には列の名前の別名を付ける（Drizzle の型が別名を求めるため）
  const run = await drizzle(c.env.DB)
    .insert(catchPost)
    .select((qb) =>
      qb
        .select({
          id: sql`${id}`.as("id"),
          spotId: spot.id,
          userId: sql`${c.var.member.id}`.as("user_id"),
          caughtOn: sql`${input.caughtOn}`.as("caught_on"),
          species: sql`${input.species}`.as("species"),
          sizeText: sql`${input.sizeText}`.as("size_text"),
          count: sql`${input.count}`.as("count"),
          body: sql`${input.body}`.as("body"),
          createdAt: sql`${now}`.as("created_at"),
          // 編集（FR-012）はまだないので、作ったときと同じ値
          updatedAt: sql`${now}`.as("updated_at"),
          hiddenAt: sql`NULL`.as("hidden_at"),
          hiddenBy: sql`NULL`.as("hidden_by"),
        })
        .from(spot)
        // 運営者でも、非表示の釣り場には投稿できない（基本設計 §4.3）
        .where(and(eq(spot.id, input.spotId), isNull(spot.hiddenAt))),
    )
    .run();
  if (run.meta.changes === 0) {
    // 釣り場がない・非表示（本文の ID なので 400。§4.5）
    return errorResponse(c, 400, "invalid_input");
  }
  return c.json<CreatedResponse>({ status: "ok", id }, 201);
});

// API-023: 自分の投稿の削除（§3.4・§4.6.3）。本文は読まない
catchRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) {
    return errorResponse(c, 404, "not_found");
  }
  const member = c.var.member;
  const db = drizzle(c.env.DB);
  // 運営者以外は、見えているもの（釣果と釣り場が表示中）だけ
  const visible: SQL[] = canSeeHidden(c.env, member)
    ? []
    : [
        isNull(catchPost.hiddenAt),
        sql`EXISTS (SELECT 1 FROM ${spot} WHERE ${spot.id} = ${catchPost.spotId} AND ${spot.hiddenAt} IS NULL)`,
      ];
  const deleted = await db
    .delete(catchPost)
    .where(and(eq(catchPost.id, id), eq(catchPost.userId, member.id), ...visible))
    .run();
  if (deleted.meta.changes > 0) {
    return c.json<OkResponse>({ status: "ok" });
  }
  // 0 行: 同じ見え方の条件で読み直し、なければ 404、あれば（他人の投稿）403（運営者でも他人の投稿は消せない）
  const found = await db
    .select({ id: catchPost.id })
    .from(catchPost)
    .where(and(eq(catchPost.id, id), ...visible))
    .limit(1);
  return found.length === 0
    ? errorResponse(c, 404, "not_found")
    : errorResponse(c, 403, "forbidden");
});
