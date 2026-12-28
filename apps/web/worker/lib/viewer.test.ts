import { describe, expect, it } from "vitest";
import type { Member } from "../middleware/session";
import { canSeeHidden } from "./viewer";

// UT-FT-005（詳細設計 features.md §2.3。FR-032）
const env = {
  ALLOWED_EMAILS: "member@example.com,admin@example.com",
  ADMIN_EMAILS: "admin@example.com",
};

function member(email: string): Member {
  return { id: "user-1", email, displayName: "テスト", termsAcceptedAt: new Date(0) };
}

describe("UT-FT-005: canSeeHidden", () => {
  it("運営者は true", () => {
    expect(canSeeHidden(env, member("admin@example.com"))).toBe(true);
  });

  it("運営者でないメンバーは false", () => {
    expect(canSeeHidden(env, member("member@example.com"))).toBe(false);
  });

  it("ADMIN_EMAILS にあっても、許可アドレスから外れていれば false", () => {
    expect(
      canSeeHidden({ ...env, ALLOWED_EMAILS: "member@example.com" }, member("admin@example.com")),
    ).toBe(false);
  });

  it("判定のたびに env から読む（運営者から外せば、すぐ false）", () => {
    const changing = { ...env };
    expect(canSeeHidden(changing, member("admin@example.com"))).toBe(true);

    changing.ADMIN_EMAILS = "";

    expect(canSeeHidden(changing, member("admin@example.com"))).toBe(false);
  });
});
