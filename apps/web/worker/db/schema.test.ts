import { env } from "cloudflare:workers";
import { getTableName, is, SQL } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, it } from "vitest";
import { resetAuthTables } from "../../test/auth-helpers";
import {
  countFeatureRows,
  insertCatch,
  insertReport,
  insertSpot,
  insertUser,
  resetFeatureTables,
} from "../../test/feature-helpers";
import {
  account,
  catchPost,
  rateLimit,
  report,
  session,
  spot,
  spotChange,
  user,
  verification,
} from "./schema";

// 詳細設計 auth.md §2.4 の外部キー・一意・索引を、Drizzle のスキーマから読み取って照合する（UT-AU-053）。
// getTableConfig は、外部キーの references(() => ...) と索引の (t) => [...] を呼ぶので、
// schema.ts の関数のカバレッジもこれで満たす（§7）。

function columnName(column: unknown): string {
  if (is(column, SQL)) {
    throw new Error("索引に式は使わない設計");
  }
  return (column as { name: string }).name;
}

function describeTable(table: SQLiteTable) {
  const config = getTableConfig(table);
  return {
    name: config.name,
    foreignKeys: config.foreignKeys.map((fk) => {
      const ref = fk.reference();
      return {
        columns: ref.columns.map((c) => c.name),
        foreignTable: getTableName(ref.foreignTable),
        foreignColumns: ref.foreignColumns.map((c) => c.name),
        onDelete: fk.onDelete,
      };
    }),
    uniqueIndexes: config.indexes
      .filter((i) => i.config.unique)
      .map((i) => i.config.columns.map(columnName)),
    indexes: config.indexes
      .filter((i) => !i.config.unique)
      .map((i) => i.config.columns.map(columnName)),
    // 一意は「一意の索引」で書く。列の .unique() や unique() の制約は使わない
    uniqueColumns: config.columns.filter((c) => c.isUnique).map((c) => c.name),
    uniqueConstraints: config.uniqueConstraints.length,
    checks: config.checks.length,
    compositePrimaryKeys: config.primaryKeys.map((pk) => pk.columns.map((c) => c.name)),
    primaryKey: config.columns.filter((c) => c.primary).map((c) => c.name),
  };
}

const noExtras = {
  uniqueColumns: [],
  uniqueConstraints: 0,
  checks: 0,
  compositePrimaryKeys: [],
  primaryKey: ["id"],
};

const cascadeToUser = {
  columns: ["user_id"],
  foreignTable: "user",
  foreignColumns: ["id"],
  onDelete: "cascade",
};

describe("UT-AU-053: auth tables match detailed design §2.4", () => {
  it("user: unique email, no foreign keys or other indexes", () => {
    expect(describeTable(user)).toEqual({
      name: "user",
      foreignKeys: [],
      uniqueIndexes: [["email"]],
      indexes: [],
      ...noExtras,
    });
  });

  it("session: user_id → user.id (cascade), unique token, index on user_id", () => {
    expect(describeTable(session)).toEqual({
      name: "session",
      foreignKeys: [cascadeToUser],
      uniqueIndexes: [["token"]],
      indexes: [["user_id"]],
      ...noExtras,
    });
  });

  it("account: user_id → user.id (cascade), unique provider_id + account_id, index on user_id", () => {
    expect(describeTable(account)).toEqual({
      name: "account",
      foreignKeys: [cascadeToUser],
      uniqueIndexes: [["provider_id", "account_id"]],
      indexes: [["user_id"]],
      ...noExtras,
    });
  });

  it("verification: index on identifier only, no index on expires_at", () => {
    const described = describeTable(verification);

    expect(described).toEqual({
      name: "verification",
      foreignKeys: [],
      uniqueIndexes: [],
      indexes: [["identifier"]],
      ...noExtras,
    });
    expect(described.indexes.flat()).not.toContain("expires_at");
  });
});

// ---- 詳細設計 features.md §2.2（UT-FT-001）----

// 列の名前・型・NULL 不可・既定の値（§2.2 の表の「型」「NULL」「既定」）
function describeColumns(table: SQLiteTable): unknown[][] {
  return getTableConfig(table).columns.map((c): unknown[] => [
    c.name,
    c.getSQLType(),
    c.notNull ? "not null" : "null",
    c.default as unknown,
  ]);
}

function toUser(column: string, onDelete: "cascade" | "set null") {
  return { columns: [column], foreignTable: "user", foreignColumns: ["id"], onDelete };
}

function toSpot(column: string) {
  // 釣り場は消さないので ON DELETE を付けない（no action）
  return { columns: [column], foreignTable: "spot", foreignColumns: ["id"], onDelete: undefined };
}

// 料金・釣りの可否の 1 組の列（spot）
function infoColumns(prefix: "fee" | "fishing", statusName: string) {
  return [
    [statusName, "text", "not null", "unknown"],
    [`${prefix}_note`, "text", "null", undefined],
    [`${prefix}_source`, "text", "null", undefined],
    [`${prefix}_source_note`, "text", "null", undefined],
    [`${prefix}_source_url`, "text", "null", undefined],
    [`${prefix}_checked_on`, "text", "null", undefined],
    [`${prefix}_updated_by`, "text", "null", undefined],
  ];
}

describe("UT-FT-001: 釣り場・釣果・変更履歴・通報・回数のテーブルが §2.2 と一致する", () => {
  it("spot: 主キーだけ（索引なし）。入力したメンバーなどは user.id へ（set null）", () => {
    expect(describeTable(spot)).toEqual({
      name: "spot",
      foreignKeys: [
        toUser("fee_updated_by", "set null"),
        toUser("fishing_updated_by", "set null"),
        toUser("created_by", "set null"),
        toUser("hidden_by", "set null"),
      ],
      uniqueIndexes: [],
      indexes: [],
      ...noExtras,
    });
    expect(describeColumns(spot)).toEqual([
      ["id", "text", "not null", undefined],
      ["name", "text", "not null", undefined],
      ["lat", "real", "not null", undefined],
      ["lng", "real", "not null", undefined],
      ...infoColumns("fee", "fee_status"),
      ...infoColumns("fishing", "fishing_status"),
      ["created_by", "text", "null", undefined],
      ["created_at", "integer", "not null", undefined],
      ["updated_at", "integer", "not null", undefined],
      ["hidden_at", "integer", "null", undefined],
      ["hidden_by", "text", "null", undefined],
    ]);
  });

  it("catch_post: spot_id → spot.id、user_id → user.id（cascade）。3 つの索引", () => {
    expect(describeTable(catchPost)).toEqual({
      name: "catch_post",
      foreignKeys: [
        toSpot("spot_id"),
        toUser("user_id", "cascade"),
        toUser("hidden_by", "set null"),
      ],
      uniqueIndexes: [],
      indexes: [["created_at", "id"], ["spot_id", "created_at", "id"], ["user_id"]],
      ...noExtras,
    });
    expect(getTableConfig(catchPost).indexes.map((i) => i.config.name)).toEqual([
      "catch_post_created_idx",
      "catch_post_spot_created_idx",
      "catch_post_user_idx",
    ]);
    expect(describeColumns(catchPost)).toEqual([
      ["id", "text", "not null", undefined],
      ["spot_id", "text", "not null", undefined],
      ["user_id", "text", "not null", undefined],
      ["caught_on", "text", "not null", undefined],
      ["species", "text", "null", undefined],
      ["size_text", "text", "null", undefined],
      ["count", "integer", "null", undefined],
      ["body", "text", "null", undefined],
      ["created_at", "integer", "not null", undefined],
      ["updated_at", "integer", "not null", undefined],
      ["hidden_at", "integer", "null", undefined],
      ["hidden_by", "text", "null", undefined],
    ]);
  });

  it("spot_change: spot_id → spot.id、changed_by → user.id（set null）。索引は (spot_id, changed_at, id)", () => {
    expect(describeTable(spotChange)).toEqual({
      name: "spot_change",
      foreignKeys: [toSpot("spot_id"), toUser("changed_by", "set null")],
      uniqueIndexes: [],
      indexes: [["spot_id", "changed_at", "id"]],
      ...noExtras,
    });
    expect(getTableConfig(spotChange).indexes.map((i) => i.config.name)).toEqual([
      "spot_change_spot_changed_idx",
    ]);
    expect(describeColumns(spotChange)).toEqual([
      ["id", "text", "not null", undefined],
      ["spot_id", "text", "not null", undefined],
      ["field", "text", "not null", undefined],
      ["old_value", "text", "null", undefined],
      ["new_value", "text", "null", undefined],
      ["note", "text", "null", undefined],
      ["changed_by", "text", "null", undefined],
      ["changed_at", "integer", "not null", undefined],
    ]);
  });

  it("report: target_id に外部キーなし。spot_id → spot.id。索引は (created_at, id) だけ", () => {
    expect(describeTable(report)).toEqual({
      name: "report",
      foreignKeys: [
        toSpot("spot_id"),
        toUser("reporter_id", "set null"),
        toUser("handled_by", "set null"),
      ],
      uniqueIndexes: [],
      indexes: [["created_at", "id"]],
      ...noExtras,
    });
    expect(getTableConfig(report).indexes.map((i) => i.config.name)).toEqual([
      "report_created_idx",
    ]);
    expect(describeColumns(report)).toEqual([
      ["id", "text", "not null", undefined],
      ["target_type", "text", "not null", undefined],
      ["target_id", "text", "not null", undefined],
      ["spot_id", "text", "not null", undefined],
      ["reason", "text", "not null", undefined],
      ["memo", "text", "null", undefined],
      ["status", "text", "not null", "open"],
      ["reporter_id", "text", "null", undefined],
      ["created_at", "integer", "not null", undefined],
      ["handled_at", "integer", "null", undefined],
      ["handled_by", "text", "null", undefined],
    ]);
  });

  it("rate_limit: 主キーは (user_id, action, day) の組。user_id → user.id（cascade）。ほかの索引なし", () => {
    expect(describeTable(rateLimit)).toEqual({
      name: "rate_limit",
      foreignKeys: [toUser("user_id", "cascade")],
      uniqueIndexes: [],
      indexes: [],
      ...noExtras,
      compositePrimaryKeys: [["user_id", "action", "day"]],
      primaryKey: [],
    });
    expect(describeColumns(rateLimit)).toEqual([
      ["user_id", "text", "not null", undefined],
      ["action", "text", "not null", undefined],
      ["day", "text", "not null", undefined],
      ["count", "integer", "not null", 0],
    ]);
  });
});

// 要確認 C-F08: D1 が外部キーの制約を守らせ、ON DELETE が効くこと（FR-006 の手順の前提）
describe("UT-FT-001（C-F08）: user の行を消したときの ON DELETE", () => {
  const MEMBER = "member@example.com";
  const ADMIN = "admin@example.com";

  beforeEach(async () => {
    await resetFeatureTables();
    await resetAuthTables();
  });

  it("入力したメンバーなどの列は空になり、釣果と回数の行は消える。ほかの人の行は残る", async () => {
    const memberId = await insertUser(MEMBER);
    const adminId = await insertUser(ADMIN);
    const now = new Date();
    const spotId = await insertSpot({
      createdBy: memberId,
      feeUpdatedBy: memberId,
      fishingUpdatedBy: memberId,
      hiddenAt: now,
      hiddenBy: memberId,
    });
    const memberCatch = await insertCatch({
      spotId,
      userId: memberId,
      hiddenAt: now,
      hiddenBy: memberId,
    });
    const adminCatch = await insertCatch({
      spotId,
      userId: adminId,
      hiddenAt: now,
      hiddenBy: memberId,
    });
    const reportId = await insertReport({
      targetType: "catch",
      targetId: memberCatch,
      spotId,
      reporterId: memberId,
      handledAt: now,
      handledBy: memberId,
    });
    const db = drizzle(env.DB);
    const changeId = crypto.randomUUID();
    await db.insert(spotChange).values({
      id: changeId,
      spotId,
      field: "created",
      newValue: "テストの釣り場",
      changedBy: memberId,
      changedAt: now,
    });
    await db.insert(rateLimit).values([
      { userId: memberId, action: "spot_change_rows", day: "2026-12-28", count: 3 },
      { userId: adminId, action: "spot_change_rows", day: "2026-12-28", count: 1 },
    ]);

    await env.DB.prepare("DELETE FROM user WHERE id = ?").bind(memberId).run();

    expect(
      await env.DB.prepare(
        "SELECT created_by, fee_updated_by, fishing_updated_by, hidden_by FROM spot WHERE id = ?",
      )
        .bind(spotId)
        .first(),
    ).toEqual({
      created_by: null,
      fee_updated_by: null,
      fishing_updated_by: null,
      hidden_by: null,
    });
    const catches = await env.DB.prepare("SELECT id, hidden_by FROM catch_post").all();
    expect(catches.results).toEqual([{ id: adminCatch, hidden_by: null }]);
    expect(
      await env.DB.prepare("SELECT target_id, reporter_id, handled_by FROM report WHERE id = ?")
        .bind(reportId)
        .first(),
    ).toEqual({ target_id: memberCatch, reporter_id: null, handled_by: null });
    expect(
      await env.DB.prepare("SELECT changed_by FROM spot_change WHERE id = ?")
        .bind(changeId)
        .first(),
    ).toEqual({ changed_by: null });
    const limits = await env.DB.prepare("SELECT user_id, count FROM rate_limit").all();
    expect(limits.results).toEqual([{ user_id: adminId, count: 1 }]);
  });

  it("ない user・ない spot を指す行は入れられない（外部キーの制約が効いている）", async () => {
    const memberId = await insertUser(MEMBER);
    const missing = crypto.randomUUID();

    await expect(insertSpot({ createdBy: missing })).rejects.toThrow();
    await expect(insertCatch({ spotId: missing, userId: memberId })).rejects.toThrow();
    const spotId = await insertSpot();
    await expect(insertCatch({ spotId, userId: missing })).rejects.toThrow();
    expect(await countFeatureRows("spot")).toBe(1);
    expect(await countFeatureRows("catch_post")).toBe(0);
  });

  it("釣果のある釣り場は消せない（spot_id に ON DELETE を付けていない）", async () => {
    const memberId = await insertUser(MEMBER);
    const spotId = await insertSpot();
    await insertCatch({ spotId, userId: memberId });

    await expect(
      env.DB.prepare("DELETE FROM spot WHERE id = ?").bind(spotId).run(),
    ).rejects.toThrow();
    expect(await countFeatureRows("spot")).toBe(1);
  });
});
