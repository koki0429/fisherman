import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SpotDetailResponse, UpdateSpotResponse } from "../../shared/api";
import { ApiError, fetchSpot, updateSpot } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { SpotEditPage } from "./SpotEditPage";

// UT-FT-133: SCR-09 釣り場の情報の編集（詳細設計 features.md §3.2・§4.2.3・§4.7.2・§6.2）。FR-021〜024・U-12
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchSpot: vi.fn(),
  updateSpot: vi.fn(),
}));

const mockedFetchSpot = vi.mocked(fetchSpot);
const mockedUpdateSpot = vi.mocked(updateSpot);

const spotId = "00000000-0000-4000-8000-000000000001";
const version = 1_767_000_000_000;
const snsUrl = "https://www.facebook.com/groups/cebu/posts/1";

type Spot = SpotDetailResponse["spot"];

// 料金は有料（看板）、釣りの可否は禁止（SNS）
function spot(overrides: Partial<Spot> = {}): Spot {
  return {
    id: spotId,
    name: "Moalboal の桟橋",
    lat: 9.9426,
    lng: 123.3962,
    createdByName: "太郎",
    createdAt: version - 1000,
    version,
    hidden: false,
    fee: {
      status: "paid",
      note: "1 人 100 PHP",
      source: "sign",
      sourceNote: "入口",
      sourceUrl: null,
      checkedOn: "2026-12-20",
      updatedByName: "太郎",
    },
    fishing: {
      status: "banned",
      note: "海洋保護区",
      source: "sns",
      sourceNote: null,
      sourceUrl: snsUrl,
      checkedOn: "2026-12-21",
      updatedByName: "花子",
    },
    ...overrides,
  };
}

const unknownInfo = {
  status: "unknown",
  note: null,
  source: null,
  sourceNote: null,
  sourceUrl: null,
  checkedOn: null,
  updatedByName: null,
} as const;

function Probe() {
  const location = useLocation();
  return (
    <>
      <output data-testid="path">{location.pathname}</output>
      <output data-testid="state">{JSON.stringify(location.state)}</output>
    </>
  );
}

function renderPage() {
  render(
    <MemoryRouter initialEntries={[`/spots/${spotId}/edit`]}>
      <AuthProvider>
        <Probe />
        <Routes>
          <Route path="/spots/:id/edit" element={<SpotEditPage />} />
          <Route path="/spots/:id" element={<p>spot page</p>} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

// 1 組の欄（料金か釣りの可否）
function group(name: "料金" | "釣りの可否") {
  const element = screen.getByRole("group", { name });
  const scope = within(element);
  return {
    element,
    radio: (label: string) => scope.getByRole("radio", { name: label }),
    note: scope.getByRole("textbox", {
      name: name === "料金" ? "金額や支払い先のメモ" : "条件や禁止の内容",
    }),
    source: scope.getByRole("combobox", { name: "情報源" }),
    sourceNote: scope.getByRole("textbox", { name: "情報源の補足" }),
    // URL の欄は情報源が SNS のときだけある（ないときは null）
    sourceUrl: () => scope.queryByRole("textbox", { name: "元の投稿の URL" }),
    // ある前提で使う（ないとテストが失敗する）
    url: () => scope.getByRole("textbox", { name: "元の投稿の URL" }),
    checkedOn: scope.getByLabelText("確認日"),
  };
}

async function renderForm() {
  renderPage();
  await screen.findByRole("group", { name: "料金" });
  return {
    fee: () => group("料金"),
    fishing: () => group("釣りの可否"),
    note: screen.getByRole("textbox", { name: "変更の備考" }),
    submit: screen.getByRole("button", { name: "保存する" }),
  };
}

function change(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } });
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

beforeEach(() => {
  // フィリピン時間の 2026-12-28 23:59（UTC では 15:59）
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-28T15:59:00.000Z"));
  mockedFetchSpot.mockResolvedValue({ status: "ok", spot: spot() });
});

afterEach(() => {
  vi.useRealTimers();
  mockedFetchSpot.mockReset();
  mockedUpdateSpot.mockReset();
});

describe("UT-FT-133: SpotEditPage", () => {
  it("読み込み中は見出しと「読み込み中…」だけ", () => {
    mockedFetchSpot.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "釣り場の情報の編集" }),
    ).toBeInTheDocument();
    expect(screen.getByText("読み込み中…")).toHaveAttribute("role", "status");
    expect(mockedFetchSpot).toHaveBeenCalledExactlyOnceWith(spotId);
  });

  it("初めの値は API-032 の値。メモ・内容は値に合うときだけ押せる。SNS のときだけ URL の欄", async () => {
    const form = await renderForm();
    const fee = form.fee();
    const fishing = form.fishing();

    expect(
      screen.getByRole("heading", { level: 1, name: "釣り場の情報の編集" }),
    ).toBeInTheDocument();
    // 空白のない長い名前もはみ出さないように折り返す（SCR-07 の h1 と同じ）
    expect(screen.getByText("Moalboal の桟橋")).toHaveStyle({ overflowWrap: "anywhere" });
    expect(fee.radio("有料")).toBeChecked();
    expect(fee.radio("無料")).not.toBeChecked();
    expect(fee.note).toHaveValue("1 人 100 PHP");
    expect(fee.note).toBeEnabled();
    expect(fee.note).toHaveAccessibleDescription("100 文字まで");
    expect(fee.source).toHaveValue("sign");
    expect(
      Array.from(fee.source.querySelectorAll("option")).map((option) => option.textContent),
    ).toEqual(["情報源を選んでください", "看板", "自治体", "人づて", "SNS の投稿", "その他"]);
    expect(fee.sourceNote).toHaveValue("入口");
    expect(fee.sourceNote).toHaveAccessibleDescription("50 文字まで");
    expect(fee.sourceUrl()).not.toBeInTheDocument();
    expect(fee.checkedOn).toHaveValue("2026-12-20");
    expect(fee.checkedOn).toHaveAttribute("max", "2026-12-28");

    expect(
      within(fishing.element)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["釣り可", "条件付き", "禁止", "未確認"]);
    expect(fishing.radio("禁止")).toBeChecked();
    expect(fishing.note.tagName).toBe("TEXTAREA");
    expect(fishing.note).toHaveValue("海洋保護区");
    expect(fishing.note).toHaveAccessibleDescription("200 文字まで");
    expect(fishing.sourceUrl()).toHaveValue(snsUrl);
    expect(fishing.sourceUrl()).toHaveAccessibleDescription(
      "Facebook・Instagram・TikTok の https:// で始まる URL",
    );
    expect(form.note).toHaveValue("");
    expect(form.note).toHaveAccessibleDescription("100 文字まで");
    // maxLength は使わない（§4.7.2）
    expect(fee.note).not.toHaveAttribute("maxLength");
    expect(screen.getByRole("link", { name: "キャンセル" })).toHaveAttribute(
      "href",
      `/spots/${spotId}`,
    );
  });

  it("値を「未確認」にすると、その組のほかの欄が空になって押せない。戻すと確認日が今日で、メモは値に合うときだけ押せる", async () => {
    const user = userEvent.setup();
    const form = await renderForm();

    await user.click(form.fee().radio("未確認"));
    let fee = form.fee();
    expect(fee.note).toHaveValue("");
    expect(fee.note).toBeDisabled();
    expect(fee.source).toHaveValue("");
    expect(fee.source).toBeDisabled();
    expect(fee.sourceNote).toHaveValue("");
    expect(fee.sourceNote).toBeDisabled();
    expect(fee.checkedOn).toHaveValue("");
    expect(fee.checkedOn).toBeDisabled();

    await user.click(fee.radio("無料"));
    fee = form.fee();
    expect(fee.checkedOn).toHaveValue("2026-12-28");
    expect(fee.checkedOn).toBeEnabled();
    expect(fee.source).toBeEnabled();
    // 無料ではメモを入れられない
    expect(fee.note).toBeDisabled();

    await user.click(fee.radio("有料"));
    expect(form.fee().note).toBeEnabled();
    // 釣りの可否の組は変わらない
    expect(form.fishing().note).toHaveValue("海洋保護区");
  });

  it("未確認以外どうしで値を変えると、確認日はそのまま。メモ・内容を入れられない値にするとメモ・内容は空になる", async () => {
    const user = userEvent.setup();
    const form = await renderForm();

    await user.click(form.fee().radio("無料"));
    expect(form.fee().note).toHaveValue("");
    expect(form.fee().note).toBeDisabled();
    expect(form.fee().checkedOn).toHaveValue("2026-12-20");

    await user.click(form.fishing().radio("条件付き"));
    expect(form.fishing().note).toHaveValue("海洋保護区");
    expect(form.fishing().note).toBeEnabled();
    await user.click(form.fishing().radio("釣り可"));
    expect(form.fishing().note).toHaveValue("");
    expect(form.fishing().note).toBeDisabled();
  });

  it("情報源を SNS にすると URL の欄が出て、SNS 以外にすると URL は空になって消える", async () => {
    const user = userEvent.setup();
    const form = await renderForm();

    await user.selectOptions(form.fee().source, "sns");
    const url = form.fee().url();
    expect(url).toHaveValue("");
    change(url, "https://www.instagram.com/p/abc");

    await user.selectOptions(form.fee().source, "government");
    expect(form.fee().sourceUrl()).not.toBeInTheDocument();
    await user.selectOptions(form.fee().source, "sns");
    expect(form.fee().sourceUrl()).toHaveValue("");
  });

  it("保存: 読み込んだ時点の version と 2 組と備考を送る（空は null、URL は正規化）。200 → /spots/:id（replace）", async () => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockResolvedValue({ status: "ok", changed: 3, version: version + 5 });
    const form = await renderForm();
    change(form.fishing().url(), " HTTPS://WWW.FACEBOOK.COM/groups/cebu/posts/2 ");
    change(form.fee().sourceNote, "  ");
    change(form.note, " 現地の看板で確認 ");

    await user.click(form.submit);

    expect(mockedUpdateSpot).toHaveBeenCalledExactlyOnceWith(spotId, {
      version,
      fee: {
        status: "paid",
        note: "1 人 100 PHP",
        source: "sign",
        sourceNote: null,
        sourceUrl: null,
        checkedOn: "2026-12-20",
      },
      fishing: {
        status: "banned",
        note: "海洋保護区",
        source: "sns",
        sourceNote: null,
        sourceUrl: "https://www.facebook.com/groups/cebu/posts/2",
        checkedOn: "2026-12-21",
      },
      note: "現地の看板で確認",
    });
    expect(await screen.findByText("spot page")).toBeInTheDocument();
    expect(pathOf()).toBe(`/spots/${spotId}`);
    expect(screen.getByTestId("state")).toHaveTextContent("null");
  });

  it("未確認の組は、ほかの項目をすべて null で送る", async () => {
    const user = userEvent.setup();
    mockedFetchSpot.mockResolvedValue({
      status: "ok",
      spot: spot({ fee: unknownInfo, fishing: unknownInfo }),
    });
    mockedUpdateSpot.mockResolvedValue({ status: "ok", changed: 0, version });
    const form = await renderForm();
    expect(form.fee().radio("未確認")).toBeChecked();
    expect(form.fee().source).toBeDisabled();

    await user.click(form.submit);

    const empty = { note: null, source: null, sourceNote: null, sourceUrl: null, checkedOn: null };
    expect(mockedUpdateSpot).toHaveBeenCalledExactlyOnceWith(spotId, {
      version,
      fee: { status: "unknown", ...empty },
      fishing: { status: "unknown", ...empty },
      note: null,
    });
  });

  it("changed: 0 → 詳細の画面に「変更はありません。」を出してもらう印を付けて移る", async () => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockResolvedValue({ status: "ok", changed: 0, version });
    const form = await renderForm();

    await user.click(form.submit);

    expect(await screen.findByText("spot page")).toBeInTheDocument();
    expect(screen.getByTestId("state")).toHaveTextContent('{"noChange":true}');
  });

  it("FR-023: 未確認以外で情報源・確認日がない、SNS で URL がない → 項目ごとの理由。最初のだめな項目にフォーカス", async () => {
    const user = userEvent.setup();
    mockedFetchSpot.mockResolvedValue({
      status: "ok",
      spot: spot({ fee: unknownInfo, fishing: unknownInfo }),
    });
    const form = await renderForm();
    await user.click(form.fee().radio("有料"));
    change(form.fee().checkedOn, "");
    await user.click(form.fishing().radio("禁止"));
    await user.selectOptions(form.fishing().source, "sns");

    await user.click(form.submit);

    const fee = form.fee();
    const fishing = form.fishing();
    expect(fee.source).toHaveAccessibleDescription("選んでください。");
    expect(fee.source).toHaveAttribute("aria-invalid", "true");
    expect(fee.checkedOn).toHaveAccessibleDescription("入力してください。");
    expect(fishing.sourceUrl()).toHaveAccessibleDescription(
      "Facebook・Instagram・TikTok の https:// で始まる URL 入力してください。",
    );
    expect(fishing.source).toHaveAttribute("aria-invalid", "false");
    expect(fee.source).toHaveFocus();
    expect(mockedUpdateSpot).not.toHaveBeenCalled();
  });

  it("文字の規則と URL・未来の日付の理由（{max} の文字数・複数行の文言）", async () => {
    const user = userEvent.setup();
    const form = await renderForm();
    change(form.fee().note, "あ".repeat(101));
    change(form.fee().sourceNote, "い".repeat(51));
    change(form.fee().checkedOn, "2026-12-29");
    change(form.fishing().note, "a\tb");
    change(form.fishing().url(), "https://evil-facebook.com/x");
    // 文字の向きを変える記号（U+202E）
    change(form.note, "a\u202Eb");

    await user.click(form.submit);

    const fee = form.fee();
    const fishing = form.fishing();
    expect(fee.note).toHaveAccessibleDescription("100 文字まで 100 文字までです。");
    expect(fee.sourceNote).toHaveAccessibleDescription("50 文字まで 50 文字までです。");
    expect(fee.checkedOn).toHaveAccessibleDescription("今日より後の日付は選べません。");
    expect(fishing.note).toHaveAccessibleDescription(
      "200 文字まで タブや、文字の向きを変える記号などは使えません。",
    );
    expect(fishing.sourceUrl()).toHaveAccessibleDescription(
      "Facebook・Instagram・TikTok の https:// で始まる URL Facebook・Instagram・TikTok の https:// で始まる URL を入力してください。",
    );
    expect(form.note).toHaveAccessibleDescription(
      "100 文字まで 改行や、文字の向きを変える記号などは使えません。",
    );
    expect(fee.note).toHaveFocus();
    expect(mockedUpdateSpot).not.toHaveBeenCalled();

    // 直して送ると、理由は消える
    mockedUpdateSpot.mockResolvedValue({ status: "ok", changed: 1, version: version + 1 });
    change(form.fee().note, "100 PHP");
    change(form.fee().sourceNote, "");
    change(form.fee().checkedOn, "2026-12-28");
    change(form.fishing().note, "保護区");
    change(form.fishing().url(), snsUrl);
    change(form.note, "");
    await user.click(form.submit);
    expect(mockedUpdateSpot).toHaveBeenCalledTimes(1);
  });

  it("送っている間は押せない。429 → 上限の文言で入力が残る", async () => {
    const user = userEvent.setup();
    let reject!: (reason: unknown) => void;
    mockedUpdateSpot.mockReturnValue(
      new Promise<UpdateSpotResponse>((_resolve, rejectFn) => {
        reject = rejectFn;
      }),
    );
    const form = await renderForm();
    change(form.note, "備考");

    await user.click(form.submit);
    expect(form.submit).toBeDisabled();

    await act(async () => {
      reject(new ApiError(429, "rate_limited"));
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(/^今日の釣り場の変更の上限/u);
    expect(form.submit).toHaveAccessibleDescription(/^今日の釣り場の変更の上限/u);
    expect(form.submit).toBeEnabled();
    expect(form.note).toHaveValue("備考");
    expect(pathOf()).toBe(`/spots/${spotId}/edit`);
  });

  it("409 → 「ほかのメンバーが先に更新しました。」と「読み込み直す」。押すと API-032 を読み直し、入力を捨てる", async () => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockRejectedValue(new ApiError(409, "conflict"));
    const form = await renderForm();
    change(form.note, "備考");
    await user.click(form.fee().radio("無料"));

    await user.click(form.submit);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("ほかのメンバーが先に更新しました。読み込み直してください。");
    expect(form.submit).toBeEnabled();
    mockedFetchSpot.mockResolvedValue({
      status: "ok",
      spot: spot({ version: version + 9, fee: { ...spot().fee, note: "1 人 200 PHP" } }),
    });

    await user.click(within(alert).getByRole("button", { name: "読み込み直す" }));

    await screen.findByRole("group", { name: "料金" });
    const fee = group("料金");
    expect(mockedFetchSpot).toHaveBeenCalledTimes(2);
    expect(fee.radio("有料")).toBeChecked();
    expect(fee.note).toHaveValue("1 人 200 PHP");
    expect(screen.getByRole("textbox", { name: "変更の備考" })).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    // 読み直した version で送る
    mockedUpdateSpot.mockResolvedValue({ status: "ok", changed: 0, version: version + 9 });
    await user.click(screen.getByRole("button", { name: "保存する" }));
    expect(mockedUpdateSpot).toHaveBeenLastCalledWith(
      spotId,
      expect.objectContaining({ version: version + 9 }),
    );
  });

  it("保存の 404（非表示にされた・ない）→ 「釣り場が見つかりません。」", async () => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockRejectedValue(new ApiError(404, "not_found"));
    const form = await renderForm();

    await user.click(form.submit);

    expect(
      await screen.findByRole("heading", { level: 1, name: "釣り場が見つかりません。" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "地図に戻る" })).toHaveAttribute("href", "/map");
    expect(screen.queryByRole("button", { name: "保存する" })).not.toBeInTheDocument();
  });

  it.each([
    ["400", new ApiError(400, "invalid_input"), "入力の内容を確かめて、もう一度お試しください。"],
    [
      "500",
      new ApiError(500, "internal"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
  ])("保存の %s → 文言を出す", async (_label, error, message) => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockRejectedValue(error);
    const form = await renderForm();

    await user.click(form.submit);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(pathOf()).toBe(`/spots/${spotId}/edit`);
  });

  it("保存の 401 → /login", async () => {
    const user = userEvent.setup();
    mockedUpdateSpot.mockRejectedValue(new ApiError(401, "unauthorized"));
    const form = await renderForm();

    await user.click(form.submit);

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });

  it("読み込みの 404 → 「釣り場が見つかりません。」と地図へのリンク", async () => {
    mockedFetchSpot.mockRejectedValue(new ApiError(404, "not_found"));
    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "釣り場が見つかりません。" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "地図に戻る" })).toHaveAttribute("href", "/map");
  });

  it("読み込みの 500 → errorUnknown", async () => {
    mockedFetchSpot.mockRejectedValueOnce(new ApiError(500, "internal"));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "釣り場の情報の編集" }),
    ).toBeInTheDocument();
  });

  it("読み込みの 401 → /login", async () => {
    mockedFetchSpot.mockRejectedValue(new ApiError(401, "unauthorized"));
    renderPage();

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });
});
