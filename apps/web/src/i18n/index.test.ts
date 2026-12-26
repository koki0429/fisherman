import { describe, expect, it } from "vitest";
import { defaultLocale, detectLocale, isLocale, localeNames, locales, translate } from "./index";
import { en, ja } from "./messages";

describe("isLocale", () => {
  it.each(["en", "ja"])("accepts supported locale %s", (value) => {
    expect(isLocale(value)).toBe(true);
  });

  it.each(["fr", "", "EN", "ja-JP"])("rejects unsupported value %j", (value) => {
    expect(isLocale(value)).toBe(false);
  });
});

describe("detectLocale", () => {
  it("picks Japanese from a regional tag", () => {
    expect(detectLocale(["ja-JP", "en-US"])).toBe("ja");
  });

  it("is case-insensitive", () => {
    expect(detectLocale(["EN-gb"])).toBe("en");
  });

  it("skips unsupported languages and uses the first supported one", () => {
    expect(detectLocale(["fil-PH", "fr", "ja"])).toBe("ja");
  });

  it("falls back to the default locale when nothing matches", () => {
    expect(detectLocale(["ceb", "ko-KR"])).toBe("en");
    expect(detectLocale([])).toBe(defaultLocale);
  });
});

describe("translate", () => {
  it("returns the message for each locale", () => {
    expect(translate("en", "healthOk")).toBe("OK");
    expect(translate("ja", "healthOk")).toBe("正常");
  });

  it("has the same keys in every dictionary", () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
  });

  it("has a display name for every locale", () => {
    expect(locales.map((code) => localeNames[code])).toEqual(["English", "日本語"]);
  });
});
