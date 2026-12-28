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

// UT-FT-108: 文言の {名前} の置き換え（詳細設計 features.md §2.1 #30）
describe("UT-FT-108: t の置き換え", () => {
  it("params がなければ今のまま（{max} も残る）", () => {
    expect(t("fieldTooLong")).toBe("{max} 文字までです。");
    expect(t("loading")).toBe("読み込み中…");
  });

  it("{max} を params の値に置き換える（数値・文字）", () => {
    expect(t("fieldTooLong", { max: 50 })).toBe("50 文字までです。");
    expect(t("fieldMaxHelp", { max: "100" })).toBe("100 文字まで");
  });

  it("params にない名前の {名前} は残す", () => {
    expect(t("fieldTooLong", {})).toBe("{max} 文字までです。");
    expect(t("fieldTooLong", { min: 1 })).toBe("{max} 文字までです。");
  });

  it("params のプロトタイプの項目では置き換えない", () => {
    expect(t("fieldTooLong", Object.create({ max: 9 }) as Record<string, number>)).toBe(
      "{max} 文字までです。",
    );
  });

  it("{名前} のない文言は params があっても変わらない", () => {
    expect(t("spotDisclaimer", { max: 1 })).toBe(
      "利用者が登録した情報で、公式の情報ではありません。現地の規則を確認してください",
    );
  });
});
