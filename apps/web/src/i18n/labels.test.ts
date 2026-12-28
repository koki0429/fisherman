import { describe, expect, it } from "vitest";
import {
  FEE_STATUSES,
  FISHING_STATUSES,
  INFO_SOURCES,
  REPORT_REASONS,
  SPOT_CHANGE_FIELDS,
} from "../../shared/domain";
import { t } from "./index";
import {
  feeStatusLabel,
  fishingStatusLabel,
  infoSourceLabel,
  reportReasonLabel,
  spotChangeFieldLabel,
  targetStateLabel,
} from "./labels";
import { ja } from "./messages";

// UT-FT-108 の labels.ts の分（詳細設計 features.md §2.1 #29・§4.8）

function labelsOf(map: Record<string, string>, values: readonly string[]) {
  return values.map((value) => t(map[value] as keyof typeof ja));
}

describe("UT-FT-108: 値の文言", () => {
  it("すべての対応が辞書にある鍵", () => {
    const maps = [
      feeStatusLabel,
      fishingStatusLabel,
      infoSourceLabel,
      reportReasonLabel,
      spotChangeFieldLabel,
      targetStateLabel,
    ];
    for (const map of maps) {
      for (const key of Object.values(map)) {
        expect(Object.hasOwn(ja, key)).toBe(true);
      }
    }
  });

  it("料金・釣りの可否・情報源・通報の理由・対象の状態の文言", () => {
    expect(labelsOf(feeStatusLabel, FEE_STATUSES)).toEqual(["無料", "有料", "未確認"]);
    expect(labelsOf(fishingStatusLabel, FISHING_STATUSES)).toEqual([
      "釣り可",
      "条件付き",
      "禁止",
      "未確認",
    ]);
    expect(labelsOf(infoSourceLabel, INFO_SOURCES)).toEqual([
      "看板",
      "自治体",
      "人づて",
      "SNS の投稿",
      "その他",
    ]);
    expect(labelsOf(reportReasonLabel, REPORT_REASONS)).toEqual([
      "違法の疑い",
      "料金の誤り",
      "危険",
      "誹謗中傷",
      "スパム",
      "その他",
    ]);
    expect(labelsOf(targetStateLabel, ["visible", "hidden", "deleted"])).toEqual([
      "表示中",
      "非表示",
      "削除済み",
    ]);
  });

  it("変更履歴の項目の名前（登録と 12 項目。項目ごとに違う文言）", () => {
    expect(t(spotChangeFieldLabel.created)).toBe("登録");
    const names = labelsOf(spotChangeFieldLabel, SPOT_CHANGE_FIELDS);
    expect(names).toEqual([
      "料金",
      "料金のメモ",
      "料金の情報源",
      "料金の情報源の補足",
      "料金の元の投稿の URL",
      "料金の確認日",
      "釣りの可否",
      "釣りの可否のメモ",
      "釣りの可否の情報源",
      "釣りの可否の情報源の補足",
      "釣りの可否の元の投稿の URL",
      "釣りの可否の確認日",
    ]);
    expect(new Set(names).size).toBe(12);
  });
});
