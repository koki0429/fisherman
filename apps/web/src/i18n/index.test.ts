import { describe, expect, it } from "vitest";
import { defaultLocale, locales, t, translate } from "./index";
import { ja } from "./messages";

describe("locales", () => {
  it("supports Japanese only", () => {
    expect(locales).toEqual(["ja"]);
    expect(defaultLocale).toBe("ja");
  });
});

describe("translate", () => {
  it("returns the Japanese message", () => {
    expect(translate("ja", "healthOk")).toBe("正常");
    expect(translate("ja", "healthError")).toBe("利用できません");
  });
});

describe("t", () => {
  it("returns the message of the default locale for every key", () => {
    for (const key of Object.keys(ja) as (keyof typeof ja)[]) {
      expect(t(key)).toBe(ja[key]);
    }
    expect(t("healthLoading")).toBe("確認中…");
  });
});
