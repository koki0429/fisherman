import { describe, expect, it } from "vitest";
import { AUTH_CALLBACK_PATH, AUTH_ERROR_PATH, GOOGLE_AUTH_ORIGIN } from "./auth";

// UT-AU-122: ログインの戻り先の決まった値（詳細設計 auth.md §6.2）
describe("UT-AU-122: shared/auth の決まった値", () => {
  it.each([
    ["AUTH_CALLBACK_PATH", AUTH_CALLBACK_PATH, "/"],
    ["AUTH_ERROR_PATH", AUTH_ERROR_PATH, "/not-invited"],
  ])("%s は自分のサイトの中のパス", (_name, value, expected) => {
    expect(value).toBe(expected);
    expect(value.startsWith("/")).toBe(true);
    expect(value.startsWith("//")).toBe(false);
  });

  it("GOOGLE_AUTH_ORIGIN は Google の https の origin そのもの", () => {
    expect(GOOGLE_AUTH_ORIGIN).toBe("https://accounts.google.com");
    expect(new URL(GOOGLE_AUTH_ORIGIN).origin).toBe(GOOGLE_AUTH_ORIGIN);
  });
});
