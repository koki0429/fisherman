import { describe, expect, it } from "vitest";
import {
  type EmailListEnv,
  isAdminEmail,
  isAllowedEmail,
  normalizeEmail,
  parseEmailList,
} from "./allowlist";

// テストのアドレスは @example.com などのダミーだけ（HNS-043 (5)）。

describe("UT-AU-001: parseEmailList", () => {
  it("normalizes each address and drops empty items", () => {
    expect(parseEmailList(" A@Example.com , b@example.com ,,")).toEqual([
      "a@example.com",
      "b@example.com",
    ]);
  });
});

describe("UT-AU-002: ALLOWED_EMAILS が未設定・空", () => {
  it.each<[string, EmailListEnv]>([
    ["未設定", {}],
    ["空文字", { ALLOWED_EMAILS: "" }],
    ["空白とコンマだけ", { ALLOWED_EMAILS: " , " }],
  ])("%s ならだれも許可しない", (_label, env) => {
    expect(parseEmailList(env.ALLOWED_EMAILS)).toEqual([]);
    expect(isAllowedEmail(env, "member@example.com")).toBe(false);
    expect(isAllowedEmail(env, "")).toBe(false);
    expect(isAllowedEmail(env, " ")).toBe(false);
  });
});

describe("UT-AU-003: 完全な一致だけ", () => {
  const env = { ALLOWED_EMAILS: "a@example.com" };

  it.each(["xa@example.com", "a@example.com.evil.test", "a@example.co"])(
    "%s は許可しない",
    (email) => {
      expect(isAllowedEmail(env, email)).toBe(false);
    },
  );

  it("一覧と同じアドレスは許可する", () => {
    expect(isAllowedEmail(env, "a@example.com")).toBe(true);
  });
});

describe("UT-AU-004: 小文字・空白の除去", () => {
  it("normalizes the address before comparing", () => {
    expect(normalizeEmail(" A@EXAMPLE.COM ")).toBe("a@example.com");
    expect(isAllowedEmail({ ALLOWED_EMAILS: "a@example.com" }, " A@EXAMPLE.COM ")).toBe(true);
  });
});

describe("UT-AU-005: isAdminEmail", () => {
  const env = {
    ALLOWED_EMAILS: "admin@example.com, member@example.com",
    ADMIN_EMAILS: "admin@example.com, former-member@example.com",
  };

  it("ADMIN と ALLOWED の両方にあれば true", () => {
    expect(isAdminEmail(env, "admin@example.com")).toBe(true);
    expect(isAdminEmail(env, " Admin@Example.com ")).toBe(true);
  });

  it("ADMIN だけにあれば false（許可アドレスから外せば運営者でもなくなる）", () => {
    expect(isAdminEmail(env, "former-member@example.com")).toBe(false);
  });

  it("ALLOWED だけにあれば false", () => {
    expect(isAdminEmail(env, "member@example.com")).toBe(false);
  });

  it("ADMIN_EMAILS が未設定ならだれも運営者ではない", () => {
    expect(isAdminEmail({ ALLOWED_EMAILS: "admin@example.com" }, "admin@example.com")).toBe(false);
  });
});
