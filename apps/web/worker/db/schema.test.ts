import { getTableName, is, SQL } from "drizzle-orm";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { account, session, user, verification } from "./schema";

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
    compositePrimaryKeys: config.primaryKeys.length,
    primaryKey: config.columns.filter((c) => c.primary).map((c) => c.name),
  };
}

const noExtras = {
  uniqueColumns: [],
  uniqueConstraints: 0,
  checks: 0,
  compositePrimaryKeys: 0,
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
