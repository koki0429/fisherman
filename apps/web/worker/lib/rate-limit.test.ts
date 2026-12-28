import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { resetAuthTables } from "../../test/auth-helpers";
import { insertUser, resetFeatureTables, setRateLimit } from "../../test/feature-helpers";
import { prepareStatement } from "./d1-statement";
import {
  countSpotChangeRows,
  exceedsLimit,
  RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS,
  readSpotChangeCount,
  SPOT_CHANGE_ROWS_PER_DAY,
  withinLimitSql,
} from "./rate-limit";
import { sql } from "drizzle-orm";

// UT-FT-039 と、上限の SQL の小さな確かめ（詳細設計 features.md §3.6。U-12）

const DAY = "2026-12-28";

describe("UT-FT-039: exceedsLimit", () => {
  it("決まった値", () => {
    expect(SPOT_CHANGE_ROWS_PER_DAY).toBe(250);
    expect(RATE_LIMIT_ACTION_SPOT_CHANGE_ROWS).toBe("spot_change_rows");
  });

  it.each([
    [238, 12, false],
    [239, 12, true],
    [250, 0, false],
    [0, 1, false],
    [250, 1, true],
  ])("(%i, %i, 250) → %s", (current, adding, expected) => {
    expect(exceedsLimit(current, adding, 250)).toBe(expected);
  });
});

describe("UT-FT-039: withinLimitSql・countSpotChangeRows・readSpotChangeCount（D1 で）", () => {
  let userId = "";

  beforeEach(async () => {
    await resetFeatureTables();
    await resetAuthTables();
    userId = await insertUser("member@example.com");
  });

  async function within(adding: number): Promise<boolean> {
    const row = await drizzle(env.DB).get<{ ok: number }>(
      sql`SELECT (${withinLimitSql(userId, DAY, adding)}) AS ok`,
    );
    return row.ok === 1;
  }

  it("行がない日は 0 として判定する（250 ちょうどは通る、251 は通らない）", async () => {
    expect(await within(250)).toBe(true);
    expect(await within(251)).toBe(false);
    expect(await readSpotChangeCount(drizzle(env.DB), userId, DAY)).toBe(0);
  });

  it("行がある日は、その数で判定する。ほかの日の行は見ない", async () => {
    await setRateLimit(userId, DAY, 238);
    await setRateLimit(userId, "2026-12-27", 250);
    expect(await within(12)).toBe(true);
    expect(await within(13)).toBe(false);
    expect(await readSpotChangeCount(drizzle(env.DB), userId, DAY)).toBe(238);
  });

  it("数え上げ: 条件が成り立つと行を作り、次からは足す。成り立たなければ何もしない", async () => {
    const db = drizzle(env.DB);
    const count = (rows: number, condition: ReturnType<typeof sql>) =>
      prepareStatement(env.DB, countSpotChangeRows(userId, DAY, rows, condition)).run();
    const yes = await count(3, sql`1 = 1`);
    expect(yes.meta.changes).toBe(1);
    expect(await readSpotChangeCount(db, userId, DAY)).toBe(3);

    await count(4, sql`1 = 1`);
    expect(await readSpotChangeCount(db, userId, DAY)).toBe(7);

    const no = await count(5, sql`1 = 0`);
    expect(no.meta.changes).toBe(0);
    expect(await readSpotChangeCount(db, userId, DAY)).toBe(7);
  });
});
