import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CatchItem,
  SpotChangeItem,
  SpotChangesResponse,
  SpotDetailResponse,
} from "../../shared/api";
import {
  ApiError,
  createReport,
  deleteCatch,
  fetchCatches,
  fetchMe,
  fetchSpot,
  fetchSpotChanges,
  setSpotVisibility,
} from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { RequireAuth } from "../auth/RequireAuth";
import { confirmAction } from "../dialogs";
import { SpotDetailPage } from "./SpotDetailPage";

// UT-FT-131: SCR-07 釣り場の詳細（詳細設計 features.md §4.4・§4.7.2・§6.2）。FR-021〜026
// 画面の API は偽物にする（API の実装に頼らない）。window.confirm は dialogs.ts ごと偽物にする
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchSpot: vi.fn(),
  fetchSpotChanges: vi.fn(),
  fetchCatches: vi.fn(),
  deleteCatch: vi.fn(),
  fetchMe: vi.fn(),
  createReport: vi.fn(),
  setSpotVisibility: vi.fn(),
}));
vi.mock("../dialogs", () => ({ confirmAction: vi.fn() }));

const mockedFetchSpot = vi.mocked(fetchSpot);
const mockedFetchSpotChanges = vi.mocked(fetchSpotChanges);
const mockedFetchCatches = vi.mocked(fetchCatches);
const mockedDeleteCatch = vi.mocked(deleteCatch);
const mockedConfirm = vi.mocked(confirmAction);
const mockedFetchMe = vi.mocked(fetchMe);
const mockedCreateReport = vi.mocked(createReport);
const mockedSetSpot = vi.mocked(setSpotVisibility);

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

const spotId = uuid(1);

type Spot = SpotDetailResponse["spot"];

function spot(overrides: Partial<Spot> = {}): Spot {
  return {
    id: spotId,
    name: "Moalboal の桟橋",
    lat: 9.9426,
    lng: 123.3962,
    createdByName: "太郎",
    createdAt: Date.UTC(2026, 11, 20),
    version: Date.UTC(2026, 11, 27),
    hidden: false,
    fee: {
      status: "unknown",
      note: null,
      source: null,
      sourceNote: null,
      sourceUrl: null,
      checkedOn: null,
      updatedByName: null,
    },
    fishing: {
      status: "unknown",
      note: null,
      source: null,
      sourceNote: null,
      sourceUrl: null,
      checkedOn: null,
      updatedByName: null,
    },
    ...overrides,
  };
}

function catchItem(n: number, overrides: Partial<CatchItem> = {}): CatchItem {
  return {
    id: uuid(100 + n),
    spot: { id: spotId, name: "Moalboal の桟橋" },
    authorName: `メンバー${n}`,
    caughtOn: "2026-12-27",
    species: `魚${n}`,
    sizeText: null,
    count: null,
    body: null,
    createdAt: Date.UTC(2026, 11, 27) - n * 60_000,
    isMine: false,
    hidden: false,
    spotHidden: false,
    ...overrides,
  };
}

// フィリピン時間の 2026-12-28 09:30
const savedAt = Date.UTC(2026, 11, 28, 1, 30);
// フィリピン時間の 2026-12-20 08:00（登録）
const createdAt = Date.UTC(2026, 11, 20, 0, 0);

function change(n: number, overrides: Partial<SpotChangeItem>): SpotChangeItem {
  return {
    id: uuid(200 + n),
    field: "fee_status",
    oldValue: null,
    newValue: null,
    note: null,
    changedByName: "太郎",
    changedAt: savedAt,
    ...overrides,
  };
}

function changes(items: SpotChangeItem[], nextCursor: string | null = null): SpotChangesResponse {
  return { status: "ok", changes: items, nextCursor };
}

function Probe() {
  const location = useLocation();
  return (
    <>
      <output data-testid="path">{`${location.pathname}${location.search}`}</output>
      <output data-testid="state">{JSON.stringify(location.state)}</output>
    </>
  );
}

function renderPage(entry: string | { pathname: string; state: unknown } = `/spots/${spotId}`) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <AuthProvider>
        <Probe />
        <Routes>
          <Route path="/spots/:id" element={<SpotDetailPage />} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function pathOf() {
  return screen.getByTestId("path").textContent;
}

async function findChangesSection() {
  return screen.findByRole("region", { name: "変更履歴" });
}

function changeItems(section: HTMLElement): string[] {
  return within(section)
    .queryAllByRole("listitem")
    .map((item) => item.textContent);
}

beforeEach(() => {
  // jsdom には IntersectionObserver がないので、ボタンだけの動き（自動の読み込みは usePagedList の UT で確かめる）
  vi.stubGlobal("IntersectionObserver", undefined);
  mockedFetchSpot.mockResolvedValue({ status: "ok", spot: spot() });
  mockedFetchCatches.mockResolvedValue({ status: "ok", catches: [], nextCursor: null });
  mockedFetchSpotChanges.mockResolvedValue(
    changes([change(0, { field: "created", newValue: "Moalboal の桟橋", changedAt: createdAt })]),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockedFetchSpot.mockReset();
  mockedFetchSpotChanges.mockReset();
  mockedFetchCatches.mockReset();
  mockedDeleteCatch.mockReset();
  mockedConfirm.mockReset();
  mockedFetchMe.mockReset();
  mockedCreateReport.mockReset();
  mockedSetSpot.mockReset();
});

describe("UT-FT-131: SpotDetailPage", () => {
  it("読み込み中は「読み込み中…」だけ", () => {
    mockedFetchSpot.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(screen.getByText("読み込み中…")).toHaveAttribute("role", "status");
    expect(mockedFetchSpot).toHaveBeenCalledExactlyOnceWith(spotId);
    expect(mockedFetchCatches).not.toHaveBeenCalled();
    expect(mockedFetchSpotChanges).not.toHaveBeenCalled();
  });

  it("FR-025: 未確認の釣り場でも注意書きを出す。名前、料金・釣りの可否は「未確認」、編集・投稿へのリンク", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Moalboal の桟橋" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(
      "利用者が登録した情報で、公式の情報ではありません。現地の規則を確認してください",
    );
    expect(screen.getByRole("region", { name: "料金" })).toHaveTextContent("料金未確認");
    expect(screen.getByRole("region", { name: "釣りの可否" })).toHaveTextContent(
      "釣りの可否未確認",
    );
    expect(screen.getByRole("link", { name: "情報を編集" })).toHaveAttribute(
      "href",
      `/spots/${spotId}/edit`,
    );
    expect(screen.getByRole("link", { name: "この釣り場の釣果を投稿" })).toHaveAttribute(
      "href",
      `/catches/new?spotId=${spotId}`,
    );
    // 運営者でない（hidden: false）ので「非表示」の印はない。編集から移ってきたのでないので「変更はありません。」もない
    expect(screen.queryByText("非表示")).not.toBeInTheDocument();
    expect(screen.queryByText("変更はありません。")).not.toBeInTheDocument();
  });

  it("FR-025・FR-021〜023: 値があっても注意書きを出し、値の横に情報源・確認日・入力したメンバー", async () => {
    mockedFetchSpot.mockResolvedValue({
      status: "ok",
      spot: spot({
        fee: {
          status: "paid",
          note: "1 人 100 PHP",
          source: "sign",
          sourceNote: null,
          sourceUrl: null,
          checkedOn: "2026-12-28",
          updatedByName: "太郎",
        },
        fishing: {
          status: "banned",
          note: "海洋保護区",
          source: "sns",
          sourceNote: "Facebook",
          sourceUrl: "https://www.facebook.com/x/posts/1",
          checkedOn: "2026-12-20",
          updatedByName: null,
        },
      }),
    });
    renderPage();

    expect(await screen.findByRole("note")).toBeInTheDocument();
    const fee = screen.getByRole("region", { name: "料金" });
    expect(within(fee).getByText("有料")).toBeInTheDocument();
    expect(fee).toHaveTextContent("看板");
    expect(fee).toHaveTextContent("2026-12-28");
    expect(fee).toHaveTextContent("太郎");
    const fishing = screen.getByRole("region", { name: "釣りの可否" });
    expect(fishing).toHaveTextContent("禁止 SNS の情報");
    expect(fishing).toHaveTextContent("退会したメンバー");
    expect(
      within(fishing).getByRole("link", { name: "元の投稿を開く（新しいタブ）" }),
    ).toHaveAttribute("href", "https://www.facebook.com/x/posts/1");
  });

  it("運営者に返る非表示の釣り場は「非表示」の印", async () => {
    mockedFetchSpot.mockResolvedValue({ status: "ok", spot: spot({ hidden: true }) });
    renderPage();

    expect(await screen.findByText("非表示")).toBeInTheDocument();
  });

  it("編集で変わった項目がなかったとき（移るときの印）は「変更はありません。」。出したら履歴の印を消す", async () => {
    renderPage({ pathname: `/spots/${spotId}`, state: { noChange: true } });

    const message = await screen.findByText("変更はありません。");
    // 先に置いた空の role="status" の中に文言を入れる（中身ごと差し込まない）
    expect(message.tagName).toBe("SPAN");
    expect(message.parentElement).toHaveAttribute("role", "status");
    // 再読み込みや戻る操作で、また出さない（履歴の state を消す。replace なので履歴は増えない）
    expect(screen.getByTestId("state")).toHaveTextContent("null");
    expect(pathOf()).toBe(`/spots/${spotId}`);
    // 印を消したあとも、この画面にいる間は出し続ける
    expect(screen.getByText("変更はありません。")).toBeInTheDocument();
  });

  it('印がないときも、空の role="status" を先に置く。履歴の state は変えない', async () => {
    renderPage({ pathname: `/spots/${spotId}`, state: { other: 1 } });

    const note = await screen.findByRole("note");
    const status = note.previousElementSibling;
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByTestId("state")).toHaveTextContent('{"other":1}');
  });

  it("読み込み中は履歴の印を消さない（釣り場を出してから消す）", async () => {
    mockedFetchSpot.mockReturnValue(new Promise(() => undefined));
    renderPage({ pathname: `/spots/${spotId}`, state: { noChange: true } });

    expect(await screen.findByText("読み込み中…")).toBeInTheDocument();
    expect(screen.getByTestId("state")).toHaveTextContent('{"noChange":true}');
  });

  it.each([
    ["印が違う", { noChange: "true" }],
    ["印でない", "noChange"],
  ])("移るときの値が %s なら「変更はありません。」を出さない", async (_label, state) => {
    renderPage({ pathname: `/spots/${spotId}`, state });

    expect(await screen.findByRole("note")).toBeInTheDocument();
    expect(screen.queryByText("変更はありません。")).not.toBeInTheDocument();
  });

  it("404 → 「釣り場が見つかりません。」と地図へのリンク。釣果と変更履歴は読まない", async () => {
    mockedFetchSpot.mockRejectedValue(new ApiError(404, "not_found"));
    renderPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "釣り場が見つかりません。" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "地図に戻る" })).toHaveAttribute("href", "/map");
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(mockedFetchCatches).not.toHaveBeenCalled();
    expect(mockedFetchSpotChanges).not.toHaveBeenCalled();
  });

  it("500 → errorUnknown", async () => {
    mockedFetchSpot.mockRejectedValue(new ApiError(500, "internal"));
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    );
  });

  it("401 → /login", async () => {
    mockedFetchSpot.mockRejectedValue(new ApiError(401, "unauthorized"));
    renderPage();

    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(pathOf()).toBe("/login");
  });

  it("この釣り場の釣果: spotId で呼び、CatchCard で出し、「もっと見る」で続きを読む", async () => {
    const user = userEvent.setup();
    mockedFetchCatches
      .mockResolvedValueOnce({
        status: "ok",
        catches: [catchItem(1), catchItem(2)],
        nextCursor: "c2",
      })
      .mockResolvedValueOnce({ status: "ok", catches: [catchItem(3)], nextCursor: null });
    renderPage();

    const section = await screen.findByRole("region", { name: "この釣り場の釣果" });
    expect(await within(section).findByText("メンバー1")).toBeInTheDocument();
    expect(within(section).getAllByRole("article")).toHaveLength(2);
    expect(mockedFetchCatches).toHaveBeenCalledExactlyOnceWith({ cursor: null, spotId });

    await user.click(within(section).getByRole("button", { name: "もっと見る" }));

    expect(await within(section).findByText("メンバー3")).toBeInTheDocument();
    expect(mockedFetchCatches).toHaveBeenLastCalledWith({ cursor: "c2", spotId });
    expect(within(section).queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
    expect(within(section).queryByText("まだ釣果がありません。")).not.toBeInTheDocument();
  });

  it("釣果が 0 件なら「まだ釣果がありません。」", async () => {
    renderPage();

    const section = await screen.findByRole("region", { name: "この釣り場の釣果" });
    expect(await within(section).findByText("まだ釣果がありません。")).toBeInTheDocument();
  });

  it("自分の釣果を削除すると一覧から消え、一覧の上に「削除しました。」を出してフォーカスを移す。404 は「見つかりません。」", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [catchItem(1, { isMine: true }), catchItem(2, { isMine: true })],
      nextCursor: null,
    });
    mockedDeleteCatch
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ApiError(404, "not_found"));
    renderPage();
    const section = await screen.findByRole("region", { name: "この釣り場の釣果" });
    await within(section).findByText("メンバー1");

    const [firstDelete] = within(section).getAllByRole("button", { name: "削除" });
    expect(firstDelete).toBeDefined();
    await user.click(firstDelete ?? section);

    const status = within(section).getByRole("status");
    await waitFor(() => {
      expect(status).toHaveTextContent("削除しました。");
    });
    expect(status).toHaveFocus();
    expect(within(section).getAllByRole("article")).toHaveLength(1);
    expect(mockedDeleteCatch).toHaveBeenCalledExactlyOnceWith(uuid(101));

    await user.click(within(section).getByRole("button", { name: "削除" }));

    await waitFor(() => {
      expect(status).toHaveTextContent("見つかりません。");
    });
    expect(within(section).queryAllByRole("article")).toHaveLength(0);
  });

  it("FR-024: 変更履歴は新しい順。同じ日時の行は項目の順。値の一覧は文字、空は「（なし）」、URL は文字だけ", async () => {
    mockedFetchSpotChanges.mockResolvedValue(
      changes([
        // 同じ保存の行（サーバーの順は id の順で、項目の順ではない）
        change(1, {
          field: "fishing_source_url",
          oldValue: null,
          newValue: "https://www.facebook.com/x/posts/1",
          note: "看板で確認",
        }),
        change(2, { field: "fee_source", oldValue: null, newValue: "sign", note: "看板で確認" }),
        change(3, {
          field: "fee_status",
          oldValue: "unknown",
          newValue: "paid",
          note: "看板で確認",
        }),
        change(4, {
          field: "fishing_status",
          oldValue: "unknown",
          newValue: "banned",
          note: "看板で確認",
        }),
        change(5, {
          field: "fishing_source",
          oldValue: null,
          newValue: "sns",
          note: "看板で確認",
        }),
        // 登録の行（退会したメンバー）
        change(6, {
          field: "created",
          oldValue: null,
          newValue: "Moalboal の桟橋",
          changedAt: createdAt,
          changedByName: null,
        }),
      ]),
    );
    renderPage();

    const section = await findChangesSection();
    await within(section).findByText(/^登録/u);
    expect(changeItems(section)).toEqual([
      "料金: 未確認 → 有料変更の備考: 看板で確認太郎 2026-12-28 09:30",
      "料金の情報源: （なし） → 看板変更の備考: 看板で確認太郎 2026-12-28 09:30",
      "釣りの可否: 未確認 → 禁止変更の備考: 看板で確認太郎 2026-12-28 09:30",
      "釣りの可否の情報源: （なし） → SNS の投稿変更の備考: 看板で確認太郎 2026-12-28 09:30",
      "釣りの可否の元の投稿の URL: （なし） → https://www.facebook.com/x/posts/1変更の備考: 看板で確認太郎 2026-12-28 09:30",
      "登録: （なし） → Moalboal の桟橋退会したメンバー 2026-12-20 08:00",
    ]);
    expect(within(section).queryByRole("link")).not.toBeInTheDocument();
    expect(within(section).getAllByRole("listitem")[0]?.querySelector("time")).toHaveAttribute(
      "datetime",
      new Date(savedAt).toISOString(),
    );
    expect(mockedFetchSpotChanges).toHaveBeenCalledExactlyOnceWith(spotId, null);
    expect(within(section).queryByText("変更履歴はありません")).not.toBeInTheDocument();
  });

  it("値の一覧にない記号（DB を直接変えたなど）は、そのまま文字で出す。toString などの名前も文言と取り違えない", async () => {
    mockedFetchSpotChanges.mockResolvedValue(
      changes([
        change(1, { field: "fee_status", oldValue: "toString", newValue: "free_trial" }),
        change(2, { field: "fee_note", oldValue: "paid", newValue: "1 人 100 PHP" }),
      ]),
    );
    renderPage();

    const section = await findChangesSection();
    await within(section).findByText(/free_trial/u);
    expect(changeItems(section)).toEqual([
      "料金: toString → free_trial太郎 2026-12-28 09:30",
      // 値の一覧でない項目（料金のメモ）は、記号と同じ文字でも置き換えない
      "料金のメモ: paid → 1 人 100 PHP太郎 2026-12-28 09:30",
    ]);
  });

  it("変更履歴の「もっと見る」で続きを読み、ページをまたいでも新しい順に並べる。0 件なら「変更履歴はありません」", async () => {
    const user = userEvent.setup();
    mockedFetchSpotChanges
      .mockResolvedValueOnce(
        changes(
          [change(1, { field: "fee_checked_on", oldValue: null, newValue: "2026-12-28" })],
          "next-cursor",
        ),
      )
      .mockResolvedValueOnce(
        changes([
          // 前のページの最後と同じ日時の行（項目の順では前）
          change(2, { field: "fee_status", oldValue: "unknown", newValue: "free" }),
        ]),
      );
    renderPage();

    const section = await findChangesSection();
    await within(section).findByText(/^料金の確認日/u);
    await user.click(within(section).getByRole("button", { name: "もっと見る" }));

    await within(section).findByText(/^料金: /u);
    expect(mockedFetchSpotChanges).toHaveBeenLastCalledWith(spotId, "next-cursor");
    expect(changeItems(section).map((text) => text.split(":")[0])).toEqual([
      "料金",
      "料金の確認日",
    ]);
  });

  it("変更履歴が 0 件なら「変更履歴はありません」", async () => {
    mockedFetchSpotChanges.mockResolvedValue(changes([]));
    renderPage();

    const section = await findChangesSection();
    expect(await within(section).findByText("変更履歴はありません")).toBeInTheDocument();
    expect(within(section).queryByRole("list")).not.toBeInTheDocument();
  });
});

// /api/me を読んだあと（運営者か、メンバーか）で描く。門番（RequireAuth）の内側
function renderAs(isAdmin: boolean) {
  mockedFetchMe.mockResolvedValue({
    status: "ok",
    displayName: isAdmin ? "運営" : "太郎",
    onboarded: true,
    isAdmin,
  });
  render(
    <MemoryRouter initialEntries={[`/spots/${spotId}`]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/spots/:id"
            element={
              <RequireAuth>
                <SpotDetailPage />
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("UT-FT-141: SpotDetailPage の通報と非表示の切り替え（F9）", () => {
  it("メンバー: 釣り場の「通報」を出し、この釣り場を通報できる。非表示の切り替えは出さない", async () => {
    const user = userEvent.setup();
    mockedCreateReport.mockResolvedValue();
    renderAs(false);
    await screen.findByRole("heading", { level: 1, name: "Moalboal の桟橋" });

    expect(screen.queryByRole("button", { name: "非表示にする" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "通報" })).toHaveAccessibleDescription(
      "この釣り場を通報します。",
    );
    await user.click(screen.getByRole("button", { name: "通報" }));
    const dialog = screen.getByRole("dialog", { name: "通報する" });
    await user.click(within(dialog).getByRole("radio", { name: "料金の誤り" }));
    await user.click(within(dialog).getByRole("button", { name: "通報する" }));

    expect(await screen.findByText("通報しました。運営者が確認します。")).toBeInTheDocument();
    expect(mockedCreateReport).toHaveBeenCalledExactlyOnceWith({
      targetType: "spot",
      targetId: spotId,
      reason: "wrong_fee",
      memo: null,
    });
  });

  it("運営者: 「非表示にする」→ setSpotVisibility(id, true) → 「非表示」の印と「表示に戻す」。この釣り場の釣果にも「釣り場が非表示」の印。解除で戻る", async () => {
    const user = userEvent.setup();
    mockedSetSpot.mockResolvedValue();
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [catchItem(1)],
      nextCursor: null,
    });
    renderAs(true);
    // 釣り場の切り替えは、この釣り場の釣果（カードごとの切り替え）より上にある
    const spotToggle = (name: string) => {
      const [first] = screen.getAllByRole("button", { name });
      if (first === undefined) {
        throw new Error(`${name} is missing`);
      }
      return first;
    };
    const section = await screen.findByRole("region", { name: "この釣り場の釣果" });
    const card = await within(section).findByRole("article");
    expect(within(card).queryByText("釣り場が非表示")).not.toBeInTheDocument();
    expect(screen.queryByText("非表示")).not.toBeInTheDocument();

    await user.click(spotToggle("非表示にする"));

    expect(await screen.findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(mockedSetSpot).toHaveBeenCalledExactlyOnceWith(spotId, true);
    expect(screen.getByText("非表示")).toBeInTheDocument();
    expect(within(card).getByText("釣り場が非表示")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "表示に戻す" }));

    expect(await screen.findAllByRole("button", { name: "非表示にする" })).toHaveLength(2);
    expect(mockedSetSpot).toHaveBeenLastCalledWith(spotId, false);
    expect(screen.queryByText("非表示")).not.toBeInTheDocument();
    expect(within(card).queryByText("釣り場が非表示")).not.toBeInTheDocument();
  });

  it("運営者: 非表示の釣り場は「表示に戻す」から。釣り場の「通報」は出さない（API-050 が 400 のため）", async () => {
    mockedFetchSpot.mockResolvedValue({ status: "ok", spot: spot({ hidden: true }) });
    renderAs(true);

    expect(await screen.findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(screen.getByText("非表示")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "通報" })).not.toBeInTheDocument();
  });

  it("運営者: 釣り場を非表示にすると、釣り場と、この釣り場の釣果の「通報」が消える。表示に戻すとまた出る", async () => {
    const user = userEvent.setup();
    mockedSetSpot.mockResolvedValue();
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [catchItem(1)],
      nextCursor: null,
    });
    renderAs(true);
    const section = await screen.findByRole("region", { name: "この釣り場の釣果" });
    const card = await within(section).findByRole("article");
    const reports = screen.getAllByRole("button", { name: "通報" });
    expect(reports).toHaveLength(2);
    // 釣り場の「通報」と釣果の「通報」は、説明で読み分けられる
    expect(reports[0]).toHaveAccessibleDescription("この釣り場を通報します。");
    expect(within(card).getByRole("button", { name: "通報" })).toHaveAccessibleDescription(
      "この釣果を通報します。",
    );

    const [spotHide] = screen.getAllByRole("button", { name: "非表示にする" });
    if (spotHide === undefined) {
      throw new Error("非表示にする is missing");
    }
    await user.click(spotHide);

    expect(await screen.findByRole("button", { name: "表示に戻す" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "通報" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "表示に戻す" }));

    expect(await screen.findAllByRole("button", { name: "通報" })).toHaveLength(2);
  });
});
