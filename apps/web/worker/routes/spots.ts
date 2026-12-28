import { and, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";
import { alias } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import type {
  CreatedResponse,
  SpotChangesResponse,
  SpotDetailResponse,
  SpotListResponse,
  UpdateSpotResponse,
} from "../../shared/api";
import { manilaToday } from "../../shared/date";
import { validateCreateSpot, validateUpdateSpot } from "../../shared/validation/spot";
import { spot, spotChange, user } from "../db/schema";
import { errorResponse } from "../errors";
import { type Cursor, decodeCursor, encodeCursor } from "../lib/cursor";
import { prepareStatement } from "../lib/d1-statement";
import { isUuid, newId } from "../lib/ids";
import { readJsonObject } from "../lib/json-body";
import {
  countSpotChangeRows,
  exceedsLimit,
  readSpotChangeCount,
  SPOT_CHANGE_ROWS_PER_DAY,
  withinLimitSql,
} from "../lib/rate-limit";
import { diffSpotInfo, spotRowInfoValues, toSpotInfoValues } from "../lib/spot-diff";
import { canSeeHidden } from "../lib/viewer";
import type { AppEnv } from "../middleware/session";

// 釣り場の API（詳細設計 features.md §2.1 #18・§4.4。API-030〜034）。①〜④ は app.ts のミドルウェアで済んでいる。
// D1 のエラーは受け止めず、app.onError（500 internal）に任せる（§2.5）。
// 応答には利用者の ID・メールアドレスを入れず、名前は表示名だけ（§2.5）。
export const spotRoutes = new Hono<AppEnv>();

// 変更履歴の 1 ページの件数（§4.1）
export const SPOT_CHANGES_PAGE_SIZE = 50;

// 見られる釣り場の条件。運営者以外は非表示のものを、ないものとして扱う（§2.3）
function visibleSpot(id: string, seeHidden: boolean): SQL | undefined {
  return seeHidden ? eq(spot.id, id) : and(eq(spot.id, id), isNull(spot.hiddenAt));
}

// API-034 の一覧の問い合わせ。新しい順（changed_at・id の大きい順）に、次のページがあるかを知るため 1 件多く読む。
// UT-FT-007 が toSQL() で計画を確かめるので、組み立てを関数にして書き出す
export function spotChangesQuery(db: DrizzleD1Database, spotId: string, cursor: Cursor | null) {
  const changer = alias(user, "changer");
  return db
    .select({
      id: spotChange.id,
      field: spotChange.field,
      oldValue: spotChange.oldValue,
      newValue: spotChange.newValue,
      note: spotChange.note,
      changedByName: changer.displayName,
      changedAt: spotChange.changedAt,
    })
    .from(spotChange)
    .leftJoin(changer, eq(spotChange.changedBy, changer.id))
    .where(
      and(
        eq(spotChange.spotId, spotId),
        cursor === null
          ? undefined
          : sql`(${spotChange.changedAt}, ${spotChange.id}) < (${cursor.at}, ${cursor.id})`,
      ),
    )
    .orderBy(desc(spotChange.changedAt), desc(spotChange.id))
    .limit(SPOT_CHANGES_PAGE_SIZE + 1);
}

// API-030: 地図と選択肢に要るものだけ。並びは決めない（画面が名前の順に並べる）
spotRoutes.get("/", async (c) => {
  const seeHidden = canSeeHidden(c.env, c.var.member);
  const rows = await drizzle(c.env.DB)
    .select({
      id: spot.id,
      name: spot.name,
      lat: spot.lat,
      lng: spot.lng,
      fishingStatus: spot.fishingStatus,
      hiddenAt: spot.hiddenAt,
    })
    .from(spot)
    .where(seeHidden ? undefined : isNull(spot.hiddenAt));
  return c.json<SpotListResponse>({
    status: "ok",
    spots: rows.map(({ hiddenAt, ...row }) => ({ ...row, hidden: hiddenAt !== null })),
  });
});

// API-031: 釣り場と、変更履歴の「登録」の 1 行と、回数の数え上げを 1 つの batch で（§3.1・§3.6）
spotRoutes.post("/", async (c) => {
  const input = validateCreateSpot(await readJsonObject(c));
  if (!input.ok) {
    return errorResponse(c, 400, "invalid_input");
  }
  const { name, lat, lng } = input.value;
  const me = c.var.member.id;
  const now = Date.now();
  const day = manilaToday(new Date(now));
  const id = newId();
  const created = sql`EXISTS (SELECT 1 FROM "spot" WHERE "id" = ${id})`;
  const d1 = c.env.DB;
  // 料金・釣りの可否は列の既定（unknown）
  const [inserted] = (await d1.batch([
    prepareStatement(
      d1,
      sql`INSERT INTO "spot" ("id", "name", "lat", "lng", "created_by", "created_at", "updated_at") SELECT ${id}, ${name}, ${lat}, ${lng}, ${me}, ${now}, ${now} WHERE ${withinLimitSql(me, day, 1)}`,
    ),
    prepareStatement(
      d1,
      sql`INSERT INTO "spot_change" ("id", "spot_id", "field", "old_value", "new_value", "note", "changed_by", "changed_at") SELECT ${newId()}, ${id}, 'created', NULL, ${name}, NULL, ${me}, ${now} WHERE ${created}`,
    ),
    prepareStatement(d1, countSpotChangeRows(me, day, 1, created)),
  ])) as [D1Result, D1Result, D1Result];
  // 0 行になるのは上限を超えるときだけ（読み直さない）
  if (inserted.meta.changes === 0) {
    return errorResponse(c, 429, "rate_limited");
  }
  return c.json<CreatedResponse>({ status: "ok", id }, 201);
});

// API-032: 詳細。入力したメンバーなどは表示名だけ（退会したメンバーは null）
spotRoutes.get("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) {
    return errorResponse(c, 404, "not_found");
  }
  const createdUser = alias(user, "created_user");
  const feeUser = alias(user, "fee_user");
  const fishingUser = alias(user, "fishing_user");
  const row = await drizzle(c.env.DB)
    .select({
      spot,
      createdByName: createdUser.displayName,
      feeUpdatedByName: feeUser.displayName,
      fishingUpdatedByName: fishingUser.displayName,
    })
    .from(spot)
    .leftJoin(createdUser, eq(spot.createdBy, createdUser.id))
    .leftJoin(feeUser, eq(spot.feeUpdatedBy, feeUser.id))
    .leftJoin(fishingUser, eq(spot.fishingUpdatedBy, fishingUser.id))
    .where(visibleSpot(id, canSeeHidden(c.env, c.var.member)))
    .get();
  if (row === undefined) {
    return errorResponse(c, 404, "not_found");
  }
  const s = row.spot;
  return c.json<SpotDetailResponse>({
    status: "ok",
    spot: {
      id: s.id,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      createdByName: row.createdByName,
      createdAt: s.createdAt.getTime(),
      version: s.updatedAt.getTime(),
      hidden: s.hiddenAt !== null,
      fee: {
        status: s.feeStatus,
        note: s.feeNote,
        source: s.feeSource,
        sourceNote: s.feeSourceNote,
        sourceUrl: s.feeSourceUrl,
        checkedOn: s.feeCheckedOn,
        updatedByName: row.feeUpdatedByName,
      },
      fishing: {
        status: s.fishingStatus,
        note: s.fishingNote,
        source: s.fishingSource,
        sourceNote: s.fishingSourceNote,
        sourceUrl: s.fishingSourceUrl,
        checkedOn: s.fishingCheckedOn,
        updatedByName: row.fishingUpdatedByName,
      },
    },
  });
});

// API-033: 情報の更新（§3.2・§3.6）。確かめる順番は、ID の形（404）→ 規則（400）→ 今の行（404）
// → 変わった項目が 0 なら 200 → batch（version・非表示・上限の条件つき）→ UPDATE が 0 行なら 429 か 409
spotRoutes.patch("/:id", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) {
    return errorResponse(c, 404, "not_found");
  }
  const now = Date.now();
  const today = manilaToday(new Date(now));
  const input = validateUpdateSpot(await readJsonObject(c), today);
  if (!input.ok) {
    return errorResponse(c, 400, "invalid_input");
  }
  const seeHidden = canSeeHidden(c.env, c.var.member);
  const db = drizzle(c.env.DB);
  const current = await db.select().from(spot).where(visibleSpot(id, seeHidden)).get();
  if (current === undefined) {
    return errorResponse(c, 404, "not_found");
  }
  const { version, fee, fishing, note } = input.value;
  const changes = diffSpotInfo(spotRowInfoValues(current), toSpotInfoValues(fee, fishing));
  const [first, ...rest] = changes;
  if (first === undefined) {
    return c.json<UpdateSpotResponse>({
      status: "ok",
      changed: 0,
      version: current.updatedAt.getTime(),
    });
  }

  const me = c.var.member.id;
  const n = changes.length;
  // 同じミリ秒に 2 回保存しても、version は必ず増える
  const savedAt = Math.max(now, version + 1);
  // 履歴の INSERT と spot の UPDATE の共通の条件: 読んだ version のまま・（運営者以外は）表示中・上限の内側
  const target = and(
    visibleSpot(id, seeHidden),
    eq(spot.updatedAt, new Date(version)),
    withinLimitSql(me, today, n),
  );
  const d1 = c.env.DB;
  const insertChange = (change: typeof first, changeId: string) =>
    prepareStatement(
      d1,
      sql`INSERT INTO "spot_change" ("id", "spot_id", "field", "old_value", "new_value", "note", "changed_by", "changed_at") SELECT ${changeId}, ${id}, ${change.field}, ${change.oldValue}, ${change.newValue}, ${note}, ${me}, ${savedAt} FROM "spot" WHERE ${target}`,
    );
  const firstChangeId = newId();
  const feeChanged = changes.some((change) => change.field.startsWith("fee_"));
  const fishingChanged = changes.some((change) => change.field.startsWith("fishing_"));
  // 履歴の INSERT を先に、UPDATE を後に（UPDATE で updated_at が変わると、そのあとの条件が成り立たなくなる）。
  // 数え上げは最後（rate_limit は最後の文でだけ変わるので、どの文も同じ今日の数で判定する）
  const results = await d1.batch([
    insertChange(first, firstChangeId),
    ...rest.map((change) => insertChange(change, newId())),
    prepareStatement(
      d1,
      db
        .update(spot)
        .set({
          feeStatus: fee.status,
          feeNote: fee.note,
          feeSource: fee.source,
          feeSourceNote: fee.sourceNote,
          feeSourceUrl: fee.sourceUrl,
          feeCheckedOn: fee.checkedOn,
          fishingStatus: fishing.status,
          fishingNote: fishing.note,
          fishingSource: fishing.source,
          fishingSourceNote: fishing.sourceNote,
          fishingSourceUrl: fishing.sourceUrl,
          fishingCheckedOn: fishing.checkedOn,
          // 入力したメンバーは、その組のどれかが変わったときだけ自分にする
          ...(feeChanged ? { feeUpdatedBy: me } : {}),
          ...(fishingChanged ? { fishingUpdatedBy: me } : {}),
          updatedAt: new Date(savedAt),
        })
        .where(target),
    ),
    prepareStatement(
      d1,
      countSpotChangeRows(
        me,
        today,
        n,
        sql`EXISTS (SELECT 1 FROM "spot_change" WHERE "id" = ${firstChangeId})`,
      ),
    ),
  ]);
  // results は履歴の n 行 → UPDATE → 数え上げの順
  const [updated] = results.slice(n) as [D1Result, D1Result];
  if (updated.meta.changes === 0) {
    // 何も書かれていない。上限を超えるなら 429（version も古いときも 429）、そうでなければ 409
    const count = await readSpotChangeCount(db, me, today);
    return exceedsLimit(count, n, SPOT_CHANGE_ROWS_PER_DAY)
      ? errorResponse(c, 429, "rate_limited")
      : errorResponse(c, 409, "conflict");
  }
  return c.json<UpdateSpotResponse>({ status: "ok", changed: n, version: savedAt });
});

// API-034: 変更履歴（50 件ずつ、新しい順）。釣り場が 404 の条件は API-032 と同じ
spotRoutes.get("/:id/changes", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) {
    return errorResponse(c, 404, "not_found");
  }
  const cursorValue = c.req.query("cursor");
  const cursor = cursorValue === undefined ? null : decodeCursor(cursorValue);
  if (cursorValue !== undefined && cursor === null) {
    return errorResponse(c, 400, "invalid_input");
  }
  const db = drizzle(c.env.DB);
  const found = await db
    .select({ id: spot.id })
    .from(spot)
    .where(visibleSpot(id, canSeeHidden(c.env, c.var.member)))
    .get();
  if (found === undefined) {
    return errorResponse(c, 404, "not_found");
  }
  const rows = await spotChangesQuery(db, id, cursor);
  const page = rows.slice(0, SPOT_CHANGES_PAGE_SIZE);
  const last = page.at(-1);
  return c.json<SpotChangesResponse>({
    status: "ok",
    changes: page.map((row) => ({ ...row, changedAt: row.changedAt.getTime() })),
    nextCursor:
      rows.length > SPOT_CHANGES_PAGE_SIZE && last !== undefined
        ? encodeCursor(last.changedAt.getTime(), last.id)
        : null,
  });
});
