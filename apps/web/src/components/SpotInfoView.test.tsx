import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SpotInfo } from "../../shared/api";
import type { FeeStatus, FishingStatus } from "../../shared/domain";
import { SpotInfoView } from "./SpotInfoView";

// UT-FT-130: SpotInfoView（詳細設計 features.md §4.3・§4.7.2・§6.2）。FR-021〜023・026

const snsUrl = "https://www.facebook.com/groups/cebu-fishing/posts/123";

function fee(overrides: Partial<SpotInfo<FeeStatus>> = {}): SpotInfo<FeeStatus> {
  return {
    status: "paid",
    note: "1 人 100 PHP",
    source: "sign",
    sourceNote: "入口の看板",
    sourceUrl: null,
    checkedOn: "2026-12-28",
    updatedByName: "太郎",
    ...overrides,
  };
}

function renderFee(
  info: SpotInfo<FeeStatus>,
  statusLabel: "feePaid" | "statusUnknown" = "feePaid",
) {
  render(
    <SpotInfoView
      title="feeTitle"
      statusLabel={statusLabel}
      noteLabel="feeNoteLabel"
      info={info}
    />,
  );
  return screen.getByRole("region", { name: "料金" });
}

// 定義の一覧を「項目の名前 → 値」の組にする
function rows(section: HTMLElement): [string, string][] {
  return within(section)
    .queryAllByRole("term")
    .map((term) => [term.textContent, term.nextElementSibling?.textContent ?? ""]);
}

describe("UT-FT-130: SpotInfoView", () => {
  it("SNS 以外: 値・メモ・情報源・補足・確認日・入力したメンバーを出し、SNS の印とリンクはない", () => {
    const section = renderFee(fee());

    expect(within(section).getByRole("heading", { level: 2, name: "料金" })).toBeInTheDocument();
    expect(within(section).getByText("有料")).toBeInTheDocument();
    expect(rows(section)).toEqual([
      ["金額や支払い先のメモ", "1 人 100 PHP"],
      ["情報源", "看板"],
      ["情報源の補足", "入口の看板"],
      ["確認日", "2026-12-28"],
      ["入力したメンバー", "太郎"],
    ]);
    expect(within(section).queryByText("SNS の情報")).not.toBeInTheDocument();
    expect(within(section).queryByRole("link")).not.toBeInTheDocument();
  });

  it("FR-026: 情報源が SNS なら「SNS の情報」の印と、新しいタブで開く元の投稿へのリンク", () => {
    const section = renderFee(
      fee({ source: "sns", sourceNote: null, sourceUrl: snsUrl, note: null }),
    );

    expect(within(section).getByText("有料").textContent).toBe("有料 SNS の情報");
    const link = within(section).getByRole("link", { name: "元の投稿を開く（新しいタブ）" });
    expect(link).toHaveAttribute("href", snsUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // 空の項目（メモ・補足）は出さない
    expect(rows(section)).toEqual([
      ["情報源", "SNS の投稿"],
      ["元の投稿の URL", "元の投稿を開く（新しいタブ）"],
      ["確認日", "2026-12-28"],
      ["入力したメンバー", "太郎"],
    ]);
  });

  it("保存した URL が条件に合わない（javascript: など）ときは、リンクにせず文字だけ", () => {
    const section = renderFee(fee({ source: "sns", sourceUrl: "javascript:alert(1)" }));

    expect(within(section).queryByRole("link")).not.toBeInTheDocument();
    expect(within(section).getByText("javascript:alert(1)").tagName).toBe("SPAN");
    expect(within(section).getByText(/SNS の情報/u)).toBeInTheDocument();
  });

  it("情報源が SNS で URL がない（DB を直接変えたなど）ときは、URL の行を出さない", () => {
    const section = renderFee(fee({ source: "sns", sourceUrl: null }));

    expect(rows(section).map(([label]) => label)).not.toContain("元の投稿の URL");
    expect(within(section).queryByRole("link")).not.toBeInTheDocument();
  });

  it("未確認: 「未確認」だけを出す（情報源・確認日・入力したメンバーは出さない）", () => {
    const section = renderFee(
      {
        status: "unknown",
        note: null,
        source: null,
        sourceNote: null,
        sourceUrl: null,
        checkedOn: null,
        updatedByName: null,
      },
      "statusUnknown",
    );

    expect(section.textContent).toBe("料金未確認");
    expect(within(section).queryByRole("term")).not.toBeInTheDocument();
  });

  it("入力したメンバーが退会している（null）ときは「退会したメンバー」。値のない情報源・確認日の行は出さない", () => {
    const section = renderFee(
      fee({ updatedByName: null, source: null, checkedOn: null, sourceNote: null, note: null }),
    );

    expect(rows(section)).toEqual([["入力したメンバー", "退会したメンバー"]]);
  });

  it("釣りの可否の内容は改行をそのまま、文字としてだけ出す", () => {
    const info: SpotInfo<FishingStatus> = {
      status: "banned",
      note: "海洋保護区\n<b>禁止</b>",
      source: "government",
      sourceNote: null,
      sourceUrl: null,
      checkedOn: "2026-12-20",
      updatedByName: "花子",
    };
    render(
      <SpotInfoView
        title="fishingTitle"
        statusLabel="fishingBanned"
        noteLabel="fishingNoteLabel"
        info={info}
      />,
    );
    const section = screen.getByRole("region", { name: "釣りの可否" });

    expect(within(section).getByText("禁止", { selector: "p" })).toBeInTheDocument();
    const note = within(section).getByText(/海洋保護区/u);
    expect(note.textContent).toBe("海洋保護区\n<b>禁止</b>");
    expect(note).toHaveStyle({ whiteSpace: "pre-wrap" });
    expect(section.querySelector("b")).toBeNull();
    expect(rows(section)[0]).toEqual(["条件や禁止の内容", "海洋保護区\n<b>禁止</b>"]);
    expect(rows(section)[1]).toEqual(["情報源", "自治体"]);
  });
});
