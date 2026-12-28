import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it } from "vitest";
import {
  createDatabaseHooks,
  stripAccountTokens,
  stripSessionClient,
  stripUserProfile,
} from "./hooks";

// フックの中身を、Better Auth を通さずに直接呼ぶ（詳細設計 auth.md §7）。
// テストのアドレスは @example.com などのダミーだけ（HNS-043 (5)）。

const testEnv = { ALLOWED_EMAILS: "member@example.com, admin@example.com" };
const hooks = createDatabaseHooks(testEnv, drizzle(env.DB));

const createdAt = new Date("2026-12-28T00:00:00.000Z");

describe("UT-AU-006: user.create.before（許可する）", () => {
  it("returns the data with name emptied and image null, keeping email", async () => {
    const result = await hooks.user.create.before({
      email: "member@example.com",
      emailVerified: true,
      name: "本名 太郎",
      image: "https://example.com/photo.png",
      createdAt,
    });

    expect(result).toEqual({
      data: {
        email: "member@example.com",
        emailVerified: true,
        name: "",
        image: null,
        createdAt,
      },
    });
  });

  it("allows an address that differs only in case and spaces", async () => {
    const result = await hooks.user.create.before({
      email: " Member@Example.COM ",
      emailVerified: true,
      name: "本名",
    });

    expect(result).toEqual({
      data: { email: " Member@Example.COM ", emailVerified: true, name: "" },
    });
  });
});

describe("UT-AU-007: user.create.before（止める）", () => {
  it.each([
    [
      "許可していないアドレス",
      { email: "stranger@example.com", emailVerified: true, name: "本名", image: null },
    ],
    [
      "emailVerified: false",
      { email: "member@example.com", emailVerified: false, name: "本名", image: null },
    ],
    ["emailVerified がない", { email: "member@example.com", name: "本名", image: null }],
  ])("%s なら false", async (_label, data) => {
    expect(await hooks.user.create.before(data)).toBe(false);
  });

  it("ALLOWED_EMAILS が未設定なら false", async () => {
    const closed = createDatabaseHooks({}, drizzle(env.DB));

    expect(
      await closed.user.create.before({ email: "member@example.com", emailVerified: true }),
    ).toBe(false);
  });
});

describe("UT-AU-008: user.update.before", () => {
  it("empties name and image when the update contains them", async () => {
    const updatedAt = new Date("2026-12-28T01:00:00.000Z");

    expect(
      await hooks.user.update.before({
        name: "本名",
        image: "https://example.com/photo.png",
        updatedAt,
      }),
    ).toEqual({ data: { name: "", image: null, updatedAt } });
  });

  it("returns the data as is, adding no keys, when the update has neither", async () => {
    const updatedAt = new Date("2026-12-28T01:00:00.000Z");
    const result = await hooks.user.update.before({ displayName: "太郎", updatedAt });

    expect(result).toEqual({ data: { displayName: "太郎", updatedAt } });
    expect(result && Object.keys(result.data)).toEqual(["displayName", "updatedAt"]);
  });

  it("stripUserProfile does not change the object it receives", () => {
    const original = { name: "本名", image: "https://example.com/photo.png" };

    stripUserProfile(original);

    expect(original).toEqual({ name: "本名", image: "https://example.com/photo.png" });
  });
});

describe("UT-AU-009: account.create.before・update.before", () => {
  const withTokens = {
    accountId: "google-account-1",
    providerId: "google",
    userId: "user-1",
    accessToken: "access-token-dummy",
    refreshToken: "refresh-token-dummy",
    idToken: "id-token-dummy",
    accessTokenExpiresAt: new Date("2026-12-28T02:00:00.000Z"),
    refreshTokenExpiresAt: new Date("2027-06-28T00:00:00.000Z"),
    scope: "openid email",
    password: "password-dummy",
  };
  const emptied = {
    accountId: "google-account-1",
    providerId: "google",
    userId: "user-1",
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
    scope: null,
    password: null,
  };

  it("create: empties all 7 token fields and keeps accountId, providerId, userId", async () => {
    expect(await hooks.account.create.before(withTokens)).toEqual({ data: emptied });
  });

  it("update: empties all 7 token fields and keeps accountId, providerId, userId", async () => {
    expect(await hooks.account.update.before(withTokens)).toEqual({ data: emptied });
  });

  it("update: empties only the fields it contains, adding no keys", async () => {
    const updatedAt = new Date("2026-12-28T01:00:00.000Z");
    const result = await hooks.account.update.before({
      accessToken: "new-access-token-dummy",
      updatedAt,
    });

    expect(result).toEqual({ data: { accessToken: null, updatedAt } });
    expect(result && Object.keys(result.data)).toEqual(["accessToken", "updatedAt"]);
  });

  it("stripAccountTokens does not change the object it receives", () => {
    const original = { ...withTokens };

    stripAccountTokens(original);

    expect(original).toEqual(withTokens);
  });
});

describe("UT-AU-010: session.create.before", () => {
  async function insertUser(id: string, email: string, emailVerified: boolean) {
    await env.DB.prepare(
      "INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES (?, '', ?, ?, ?, ?)",
    )
      .bind(id, email, emailVerified ? 1 : 0, createdAt.getTime(), createdAt.getTime())
      .run();
  }

  function sessionData(userId: string) {
    return {
      userId,
      token: "session-token-dummy",
      expiresAt: new Date("2027-01-04T00:00:00.000Z"),
      ipAddress: "203.0.113.10",
      userAgent: "Mozilla/5.0 (test)",
    };
  }

  beforeEach(async () => {
    await env.DB.prepare("DELETE FROM user").run();
    await insertUser("allowed", "Member@Example.com", true);
    await insertUser("removed", "former-member@example.com", true);
    await insertUser("unverified", "admin@example.com", false);
  });

  it("許可された利用者: ipAddress・userAgent を null にした値を返す", async () => {
    expect(await hooks.session.create.before(sessionData("allowed"))).toEqual({
      data: {
        userId: "allowed",
        token: "session-token-dummy",
        expiresAt: new Date("2027-01-04T00:00:00.000Z"),
        ipAddress: null,
        userAgent: null,
      },
    });
  });

  it.each([
    ["許可から外した利用者", "removed"],
    ["確認済みでない利用者", "unverified"],
    ["存在しない userId", "missing"],
  ])("%s なら false", async (_label, userId) => {
    expect(await hooks.session.create.before(sessionData(userId))).toBe(false);
  });

  it("does not write any row (reads only)", async () => {
    await hooks.session.create.before(sessionData("allowed"));
    const { results } = await env.DB.prepare("SELECT COUNT(*) AS n FROM session").all<{
      n: number;
    }>();

    expect(results[0]?.n).toBe(0);
  });
});

describe("UT-AU-011: session.update.before", () => {
  it("empties ipAddress and userAgent", async () => {
    const expiresAt = new Date("2027-01-05T00:00:00.000Z");

    expect(
      await hooks.session.update.before({
        expiresAt,
        ipAddress: "203.0.113.10",
        userAgent: "Mozilla/5.0 (test)",
      }),
    ).toEqual({ data: { expiresAt, ipAddress: null, userAgent: null } });
  });

  it("adds no keys when the update has neither", async () => {
    const expiresAt = new Date("2027-01-05T00:00:00.000Z");
    const result = await hooks.session.update.before({ expiresAt });

    expect(result).toEqual({ data: { expiresAt } });
    expect(result && Object.keys(result.data)).toEqual(["expiresAt"]);
  });

  it("stripSessionClient does not change the object it receives", () => {
    const original = { ipAddress: "203.0.113.10", userAgent: "Mozilla/5.0 (test)" };

    stripSessionClient(original);

    expect(original).toEqual({ ipAddress: "203.0.113.10", userAgent: "Mozilla/5.0 (test)" });
  });
});
