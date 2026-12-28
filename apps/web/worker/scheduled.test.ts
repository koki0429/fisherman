import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteExpiredVerifications } from "./scheduled";

const now = new Date("2026-12-28T19:00:00.000Z");

async function insertVerification(id: string, expiresAt: number) {
  await env.DB.prepare(
    "INSERT INTO verification (id, identifier, value, expires_at) VALUES (?, ?, ?, ?)",
  )
    .bind(id, `state-${id}`, "{}", expiresAt)
    .run();
}

async function remainingIds() {
  const { results } = await env.DB.prepare("SELECT id FROM verification ORDER BY id").all<{
    id: string;
  }>();
  return results.map((row) => row.id);
}

describe("UT-AU-047: deleteExpiredVerifications", () => {
  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM verification").run();
  });

  it("deletes only rows that expired before now (past / exactly now / future)", async () => {
    await insertVerification("past", now.getTime() - 1);
    await insertVerification("now", now.getTime());
    await insertVerification("future", now.getTime() + 1);

    await deleteExpiredVerifications(drizzle(env.DB), now);

    expect(await remainingIds()).toEqual(["future", "now"]);
  });

  it("does nothing on an empty table", async () => {
    await deleteExpiredVerifications(drizzle(env.DB), now);

    expect(await remainingIds()).toEqual([]);
  });
});
