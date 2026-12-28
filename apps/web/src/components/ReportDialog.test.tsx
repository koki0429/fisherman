import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReportTargetType } from "../../shared/domain";
import { ApiError, createReport } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { ReportDialog } from "./ReportDialog";

// UT-FT-140: ReportDialog（SCR-10。詳細設計 features.md §2.1 #53・§3.5・§4.2.5・§4.7.2・§6.2）。FR-030
// 画面の API は偽物にする（API の実装に頼らない）
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  createReport: vi.fn(),
}));

const mockedCreateReport = vi.mocked(createReport);

const targetId = "00000000-0000-4000-8000-000000000001";

const REASONS = ["違法の疑い", "料金の誤り", "危険", "誹謗中傷", "スパム", "その他"];

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderDialog(targetType: ReportTargetType = "catch", id = targetId) {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<ReportDialog targetType={targetType} targetId={id} />} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/welcome" element={<p>welcome page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function opener() {
  return screen.getByRole("button", { name: "通報" });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(opener());
  return screen.getByRole("dialog", { name: "通報する" });
}

afterEach(() => {
  mockedCreateReport.mockReset();
});

describe("UT-FT-140: ReportDialog", () => {
  it("開く前は「通報」のボタンだけ（囲みも、文言の枠もない）", () => {
    renderDialog();

    expect(opener()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("開くと、見出し「通報する」の囲みに理由のラジオ 6 つ（文言）とメモ。最初の理由にフォーカス", async () => {
    const user = userEvent.setup();
    renderDialog();

    const dialog = await openDialog(user);

    expect(opener()).toHaveAttribute("aria-expanded", "true");
    const group = within(dialog).getByRole("group", { name: "理由" });
    const radios = within(group).getAllByRole("radio");
    expect(radios.map((radio) => radio.getAttribute("value"))).toEqual([
      "illegal",
      "wrong_fee",
      "danger",
      "abuse",
      "spam",
      "other",
    ]);
    for (const name of REASONS) {
      expect(within(group).getByRole("radio", { name })).not.toBeChecked();
    }
    expect(within(group).getByRole("radio", { name: "違法の疑い" })).toHaveFocus();
    expect(
      within(dialog).getByRole("textbox", { name: "メモ（任意）" }),
    ).toHaveAccessibleDescription("200 文字まで");
    // 文言の枠は開いたときに置く（空）
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("理由なしで送ると「選んでください。」で、最初の理由にフォーカス。送らない", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("textbox", { name: "メモ（任意）" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(within(dialog).getByRole("alert")).toHaveTextContent("選んでください。");
    const group = within(dialog).getByRole("group", { name: "理由" });
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAccessibleDescription("選んでください。");
    expect(within(group).getByRole("radio", { name: "違法の疑い" })).toHaveFocus();
    expect(mockedCreateReport).not.toHaveBeenCalled();
  });

  it.each([
    ["201 文字", "あ".repeat(201), "200 文字までです。"],
    ["タブ", "a\tb", "タブや、文字の向きを変える記号などは使えません。"],
    ["バイト数（4 バイトの絵文字 151 個）", "🐟".repeat(151), "長すぎます。"],
  ])("メモの規則（%s）→ 理由を出してメモにフォーカス。送らない", async (_label, memo, message) => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "危険" }));
    const memoBox = within(dialog).getByRole("textbox", { name: "メモ（任意）" });
    await user.click(memoBox);
    await user.paste(memo);

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(within(dialog).getByRole("alert")).toHaveTextContent(message);
    expect(memoBox).toHaveAttribute("aria-invalid", "true");
    expect(memoBox).toHaveFocus();
    expect(mockedCreateReport).not.toHaveBeenCalled();
  });

  it("メモがちょうど 200 文字なら送れる。理由とメモ（改行はそのまま）、対象を送る", async () => {
    const user = userEvent.setup();
    mockedCreateReport.mockResolvedValue();
    renderDialog("spot");
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "料金の誤り" }));
    await user.click(within(dialog).getByRole("textbox", { name: "メモ（任意）" }));
    const memo = `${"あ".repeat(198)}\nい`;
    await user.paste(memo);

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await screen.findByText("通報しました。運営者が確認します。")).toBeInTheDocument();
    expect(mockedCreateReport).toHaveBeenCalledExactlyOnceWith({
      targetType: "spot",
      targetId,
      reason: "wrong_fee",
      memo,
    });
  });

  it("201 → 囲みを閉じ、「通報しました。」を role=status で出し、「通報」のボタンにフォーカスを戻す。メモが空なら null", async () => {
    const user = userEvent.setup();
    mockedCreateReport.mockResolvedValue();
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "その他" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "通報しました。運営者が確認します。",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
    expect(opener()).toHaveAttribute("aria-expanded", "false");
    expect(mockedCreateReport).toHaveBeenCalledExactlyOnceWith({
      targetType: "catch",
      targetId,
      reason: "other",
      memo: null,
    });

    // 開き直すと、文言を消し、入力も初めの状態にする
    const again = await openDialog(user);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(within(again).getByRole("radio", { name: "その他" })).not.toBeChecked();
  });

  it("送っている間は「通報する」「キャンセル」「通報」を押せず、Esc でも閉じない", async () => {
    const user = userEvent.setup();
    const pending = deferred();
    mockedCreateReport.mockReturnValue(pending.promise);
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "スパム" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(within(dialog).getByRole("button", { name: "通報する" })).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "キャンセル" })).toBeDisabled();
    expect(opener()).toBeDisabled();
    // 押せないボタンを押しても、Esc を押しても閉じない
    await user.click(opener());
    await user.click(within(dialog).getByRole("textbox", { name: "メモ（任意）" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "通報する" })).toBe(dialog);
    expect(opener()).toHaveAttribute("aria-expanded", "true");
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("送っている間に Esc を押しても閉じず、失敗の文言が囲みに出る。終わったら「通報」と Esc で閉じられる", async () => {
    const user = userEvent.setup();
    let reject!: (error: unknown) => void;
    mockedCreateReport.mockReturnValue(
      new Promise<void>((_resolve, rej) => {
        reject = rej;
      }),
    );
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "危険" }));
    await user.click(within(dialog).getByRole("button", { name: "通報する" }));
    await user.click(within(dialog).getByRole("textbox", { name: "メモ（任意）" }));
    await user.keyboard("{Escape}");

    await act(async () => {
      reject(new ApiError(400, "invalid_input"));
      await Promise.resolve();
    });

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "通報できませんでした（対象が見つかりません）。",
    );
    expect(opener()).toBeEnabled();
    await user.click(within(dialog).getByRole("textbox", { name: "メモ（任意）" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
  });

  it.each([
    ["catch", "この釣果を通報します。"],
    ["spot", "この釣り場を通報します。"],
  ] as const)("「通報」のボタンに、何を通報するかの説明が付く（%s）", (targetType, description) => {
    renderDialog(targetType);

    expect(opener()).toHaveAccessibleDescription(description);
    // 説明は読み上げのためだけ（画面には出さない）
    expect(screen.getByText(description)).not.toBeVisible();
  });

  it("400 → 「通報できませんでした（対象が見つかりません）。」。囲みは開いたまま、もう一度押せる", async () => {
    const user = userEvent.setup();
    mockedCreateReport.mockRejectedValue(new ApiError(400, "invalid_input"));
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "違法の疑い" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "通報できませんでした（対象が見つかりません）。",
    );
    const submit = within(dialog).getByRole("button", { name: "通報する" });
    expect(submit).toBeEnabled();
    expect(submit).toHaveAccessibleDescription("通報できませんでした（対象が見つかりません）。");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    ["5xx", new ApiError(500, "internal")],
    ["通信の失敗", new TypeError("network")],
  ])("%s → errorUnknown", async (_label, error) => {
    const user = userEvent.setup();
    mockedCreateReport.mockRejectedValue(error);
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "危険" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
  });

  it.each([
    ["401", new ApiError(401, "unauthorized"), "login page"],
    ["同意前", new ApiError(403, "onboarding_required"), "welcome page"],
  ])("%s → 門番の移動（handleApiError）", async (_label, error, page) => {
    const user = userEvent.setup();
    mockedCreateReport.mockRejectedValue(error);
    renderDialog();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "危険" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await screen.findByText(page)).toBeInTheDocument();
  });

  it("対象の ID の形が違う（画面が作る値なので通常は起きない）→ 送らずに「対象が見つかりません」", async () => {
    const user = userEvent.setup();
    renderDialog("catch", "not-a-uuid");
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole("radio", { name: "危険" }));

    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "通報できませんでした（対象が見つかりません）。",
    );
    // 理由とメモはだめでないので、フォーカスは押したボタンのまま
    expect(within(dialog).getByRole("button", { name: "通報する" })).toHaveFocus();
    expect(mockedCreateReport).not.toHaveBeenCalled();
  });

  it("キャンセルで閉じ、「通報」のボタンにフォーカスを戻す。通報しない", async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await openDialog(user);

    await user.click(within(dialog).getByRole("button", { name: "キャンセル" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(mockedCreateReport).not.toHaveBeenCalled();
  });

  it("Esc で閉じ、「通報」のボタンにフォーカスを戻す。ほかのキーでは閉じない", async () => {
    const user = userEvent.setup();
    renderDialog();
    await openDialog(user);

    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
  });

  it("開いている間に「通報」をもう一度押すと閉じる", async () => {
    const user = userEvent.setup();
    renderDialog();
    await openDialog(user);

    await user.click(opener());

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
  });
});
