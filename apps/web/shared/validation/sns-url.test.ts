import { describe, expect, it } from "vitest";
import { utf8ByteLength } from "../text";
import { ALLOWED_SNS_HOSTS, normalizeSnsUrl, SNS_URL_MAX_BYTES } from "./sns-url";

// UT-FT-102: SNS の投稿の URL の条件（詳細設計 features.md §4.3）
const INVALID = { ok: false, reason: "invalid_url" };

// 正規化したあとの href がちょうど bytes バイトになる URL
function urlOfBytes(bytes: number): string {
  const prefix = "https://www.facebook.com/";
  return prefix + "a".repeat(bytes - prefix.length);
}

describe("UT-FT-102: 通る URL", () => {
  it("許可するホストは 12 個", () => {
    expect(ALLOWED_SNS_HOSTS).toEqual([
      "facebook.com",
      "www.facebook.com",
      "m.facebook.com",
      "web.facebook.com",
      "fb.watch",
      "instagram.com",
      "www.instagram.com",
      "tiktok.com",
      "www.tiktok.com",
      "m.tiktok.com",
      "vt.tiktok.com",
      "vm.tiktok.com",
    ]);
    expect(SNS_URL_MAX_BYTES).toBe(500);
  });

  it.each(ALLOWED_SNS_HOSTS.map((host) => [host]))("%s の https の URL は通る", (host) => {
    expect(normalizeSnsUrl(`https://${host}/x/1?a=b#c`)).toEqual({
      ok: true,
      value: `https://${host}/x/1?a=b#c`,
    });
  });

  it("大文字のスキームとホストは、小文字に直した形（href）を返す", () => {
    expect(normalizeSnsUrl("HTTPS://WWW.FACEBOOK.COM/x")).toEqual({
      ok: true,
      value: "https://www.facebook.com/x",
    });
  });

  it("前後の空白を取り、パスがなければ / を足す", () => {
    expect(normalizeSnsUrl("  https://fb.watch  ")).toEqual({
      ok: true,
      value: "https://fb.watch/",
    });
  });

  it("日本語の入ったパスは % の形になる", () => {
    expect(normalizeSnsUrl("https://www.facebook.com/groups/釣り")).toEqual({
      ok: true,
      value: "https://www.facebook.com/groups/%E9%87%A3%E3%82%8A",
    });
  });

  it("全角の英字のドメインは、URL の標準の規則で半角に直ってから判定され、通る（C-F13）", () => {
    expect(normalizeSnsUrl("https://ｆａｃｅｂｏｏｋ.com/x")).toEqual({
      ok: true,
      value: "https://facebook.com/x",
    });
  });

  it("正規化した形で 500 バイトちょうどは通る", () => {
    const url = urlOfBytes(500);
    expect(utf8ByteLength(url)).toBe(500);
    expect(normalizeSnsUrl(url)).toEqual({ ok: true, value: url });
  });
});

describe("UT-FT-102: 通らない URL（invalid_url）", () => {
  it("正規化した形で 501 バイトは不可", () => {
    expect(normalizeSnsUrl(urlOfBytes(501))).toEqual(INVALID);
  });

  it("入力は 500 バイト以内でも、正規化で 501 バイトになれば不可（日本語のパスが % の形になる）", () => {
    const prefix = "https://www.facebook.com/";
    // 「釣」1 文字は入力で 3 バイト、% の形で 9 バイト
    const input = prefix + "a".repeat(500 - prefix.length - 9) + "釣";
    expect(utf8ByteLength(input)).toBe(494);
    expect(utf8ByteLength(new URL(input).href)).toBe(500);
    expect(normalizeSnsUrl(input)).toEqual({ ok: true, value: new URL(input).href });
    expect(normalizeSnsUrl(`${input}a`)).toEqual(INVALID);
  });

  it.each([
    ["http:", "http://www.facebook.com/x"],
    ["javascript:", "javascript:alert(1)"],
    ["javascript: の大文字と空白", " JavaScript:alert(1)"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["ftp:", "ftp://www.facebook.com/x"],
    ["似た名前のドメイン", "https://evil-facebook.com/x"],
    ["後ろに別のドメイン", "https://facebook.com.example/x"],
    ["末尾に点", "https://facebook.com./x"],
    ["一覧にないサブドメイン", "https://business.facebook.com/x"],
    ["ユーザー名つき", "https://user@facebook.com/x"],
    ["ユーザー名とパスワードつき", "https://user:pass@facebook.com/x"],
    ["ユーザー名でホストに見せかける", "https://facebook.com@evil.example/x"],
    ["ポートつき", "https://facebook.com:8443/x"],
    ["日本語のドメイン（IDN。xn-- の形になる）", "https://フェイスブック.com/x"],
    ["相対の URL", "/groups/x"],
    ["スキームなし", "www.facebook.com/x"],
    ["読めない文字列", "https://"],
    ["空文字", ""],
  ])("%s（%s）", (_label, input) => {
    expect(normalizeSnsUrl(input)).toEqual(INVALID);
  });

  it("日本語のドメインは xn-- の形のホストとして読まれる（一覧にないので不可）", () => {
    expect(new URL("https://フェイスブック.com/x").hostname.startsWith("xn--")).toBe(true);
  });

  it("https: の既定のポート 443 を書いた URL は、ポートなしの形に直って通る", () => {
    expect(normalizeSnsUrl("https://facebook.com:443/x")).toEqual({
      ok: true,
      value: "https://facebook.com/x",
    });
  });

  it.each([
    ["数値", 1],
    ["null", null],
    ["undefined", undefined],
    ["オブジェクト", { href: "https://facebook.com/x" }],
  ])("文字列でない値（%s）", (_label, input) => {
    expect(normalizeSnsUrl(input)).toEqual(INVALID);
  });
});
