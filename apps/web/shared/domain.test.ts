import { describe, expect, it } from "vitest";
import {
  FEE_STATUSES,
  FISHING_STATUSES,
  INFO_SOURCES,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
  SPOT_CHANGE_FIELDS,
} from "./domain";

// UT-FT-100: 値の一覧が詳細設計 features.md §2.2・§4.2 と一致する（DB の値・API の値になるので、変えると保存済みの行と合わなくなる）
describe("UT-FT-100: shared/domain の値の一覧", () => {
  it("料金・釣りの可否・情報源", () => {
    expect(FEE_STATUSES).toEqual(["free", "paid", "unknown"]);
    expect(FISHING_STATUSES).toEqual(["allowed", "conditional", "banned", "unknown"]);
    expect(INFO_SOURCES).toEqual(["sign", "government", "word_of_mouth", "sns", "other"]);
  });

  it("通報の理由と対象", () => {
    expect(REPORT_REASONS).toEqual(["illegal", "wrong_fee", "danger", "abuse", "spam", "other"]);
    expect(REPORT_TARGET_TYPES).toEqual(["catch", "spot"]);
  });

  it("変更履歴の項目は 12 個で、料金の 6 項目 → 釣りの可否の 6 項目の順", () => {
    const suffixes = ["status", "note", "source", "source_note", "source_url", "checked_on"];

    expect(SPOT_CHANGE_FIELDS).toEqual([
      ...suffixes.map((s) => `fee_${s}`),
      ...suffixes.map((s) => `fishing_${s}`),
    ]);
  });
});
