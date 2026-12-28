import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatchItem, CatchListResponse } from "../../shared/api";
import { ApiError, deleteCatch, fetchCatches } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { confirmAction } from "../dialogs";
import { TimelinePage } from "./TimelinePage";

// UT-FT-111（TimelinePage・CatchCard）・UT-FT-112（削除）。詳細設計 features.md §3.3・§3.4・§4.7.2・§6.2
// 画面の API は偽物にする（API の実装に頼らない）。window.confirm は dialogs.ts ごと偽物にする
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchCatches: vi.fn(),
  deleteCatch: vi.fn(),
}));
vi.mock("../dialogs", () => ({ confirmAction: vi.fn() }));

const mockedFetchCatches = vi.mocked(fetchCatches);
const mockedDeleteCatch = vi.mocked(deleteCatch);
const mockedConfirm = vi.mocked(confirmAction);

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString().padStart(12, "0")}`;
}

function catchItem(n: number, overrides: Partial<CatchItem> = {}): CatchItem {
  return {
    id: uuid(n),
    spot: { id: uuid(1000 + n), name: `釣り場${n}` },
    authorName: `メンバー${n}`,
    caughtOn: "2026-12-27",
    species: null,
    sizeText: null,
    count: null,
    body: null,
    createdAt: Date.UTC(2026, 11, 27, 0, 0) - n * 60_000,
    isMine: false,
    hidden: false,
    spotHidden: false,
    ...overrides,
  };
}

function page(from: number, to: number, nextCursor: string | null): CatchListResponse {
  const catches: CatchItem[] = [];
  for (let n = from; n <= to; n += 1) {
    catches.push(catchItem(n));
  }
  return { status: "ok", catches, nextCursor };
}

function renderTimeline() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<TimelinePage />} />
          <Route path="/login" element={<p>login page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function cards() {
  return screen.queryAllByRole("article");
}

beforeEach(() => {
  // jsdom には IntersectionObserver がないので、ボタンだけの動き（自動の読み込みは usePagedList の UT で確かめる）
  vi.stubGlobal("IntersectionObserver", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  mockedFetchCatches.mockReset();
  mockedDeleteCatch.mockReset();
  mockedConfirm.mockReset();
});

describe("UT-FT-111: TimelinePage と CatchCard", () => {
  it("1 ページ目の 20 件を出し、「もっと見る」で 40 件にする", async () => {
    const user = userEvent.setup();
    mockedFetchCatches
      .mockResolvedValueOnce(page(1, 20, "cursor-20"))
      .mockResolvedValueOnce(page(21, 40, "cursor-40"));
    renderTimeline();

    expect(screen.getByRole("heading", { level: 1, name: "タイムライン" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "釣り場1" })).toBeInTheDocument();
    expect(cards()).toHaveLength(20);
    expect(mockedFetchCatches).toHaveBeenCalledExactlyOnceWith({ cursor: null });

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    expect(await screen.findByRole("link", { name: "釣り場40" })).toBeInTheDocument();
    expect(cards()).toHaveLength(40);
    // 読み終えた続きは下に足す
    expect(cards()[20]).toHaveTextContent(/^釣り場21/u);
    expect(mockedFetchCatches).toHaveBeenLastCalledWith({ cursor: "cursor-20" });
    expect(screen.queryByText("まだ釣果がありません。")).not.toBeInTheDocument();
  });

  it("釣果 1 件の表示: 釣り場のリンク・表示名・釣った日・種類・大きさ・数・本文（改行のまま、文字として）・投稿の日時", async () => {
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [
        catchItem(1, {
          species: "アジ",
          sizeText: "25cm",
          count: 3,
          body: "朝まずめに\n<b>釣れた</b>",
          // フィリピン時間の 2026-12-28 00:05
          createdAt: Date.UTC(2026, 11, 27, 16, 5),
        }),
      ],
      nextCursor: null,
    });
    renderTimeline();

    const card = await screen.findByRole("article");
    expect(within(card).getByRole("link", { name: "釣り場1" })).toHaveAttribute(
      "href",
      `/spots/${uuid(1001)}`,
    );
    expect(within(card).getByText("メンバー1")).toBeInTheDocument();
    const terms = within(card)
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(terms).toEqual([
      ["釣った日", "2026-12-27"],
      ["魚の種類", "アジ"],
      ["大きさ（例: 30cm、1.2kg）", "25cm"],
      ["数", "3"],
    ]);
    const body = within(card).getByText(/朝まずめに/u);
    expect(body.textContent).toBe("朝まずめに\n<b>釣れた</b>");
    expect(body).toHaveStyle({ whiteSpace: "pre-wrap" });
    // 長い URL などがスマホの幅からはみ出さないように、カードの中（釣り場の名前・本文も）を折り返す
    expect(card).toHaveStyle({ overflowWrap: "anywhere" });
    expect(card.querySelector("b")).toBeNull();
    const time = within(card).getByText("2026-12-28 00:05");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("dateTime", "2026-12-27T16:05:00.000Z");
    expect(time.parentElement).toHaveTextContent("投稿 2026-12-28 00:05");
    // 他人の投稿には「削除」を出さない
    expect(within(card).queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
  });

  it("表示名が null なら「退会したメンバー」、空の任意の項目と本文は出さない", async () => {
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [catchItem(1, { authorName: null })],
      nextCursor: null,
    });
    renderTimeline();

    const card = await screen.findByRole("article");
    expect(within(card).getByText("退会したメンバー")).toBeInTheDocument();
    expect(
      within(card)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["釣った日"]);
    // 段落は表示名と投稿の日時の 2 つだけ（本文がない）
    expect(card.querySelectorAll("p")).toHaveLength(2);
  });

  it("0 件なら「まだ釣果がありません。」と「釣果を投稿」へのリンク", async () => {
    mockedFetchCatches.mockResolvedValue({ status: "ok", catches: [], nextCursor: null });
    renderTimeline();

    expect(await screen.findByText(/まだ釣果がありません。/u)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "釣果を投稿" })).toHaveAttribute(
      "href",
      "/catches/new",
    );
    expect(cards()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
  });

  it("読み込み中は 0 件の文言を出さない", () => {
    mockedFetchCatches.mockReturnValue(new Promise(() => undefined));
    renderTimeline();

    expect(screen.getByRole("button", { name: "読み込み中…" })).toBeDisabled();
    expect(screen.queryByText(/まだ釣果がありません。/u)).not.toBeInTheDocument();
  });

  it("401 なら /login に移る", async () => {
    mockedFetchCatches.mockRejectedValue(new ApiError(401, "unauthorized"));
    renderTimeline();

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });
});

describe("UT-FT-112: 自分の投稿の削除", () => {
  const mine = catchItem(1, { isMine: true });
  const others = catchItem(2);

  async function renderWithMine() {
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [mine, others],
      nextCursor: null,
    });
    renderTimeline();
    await screen.findByRole("link", { name: "釣り場1" });
    const [mineCard, othersCard] = cards() as [HTMLElement, HTMLElement];
    return { mineCard, othersCard };
  }

  it("自分の投稿にだけ「削除」を出す", async () => {
    const { mineCard, othersCard } = await renderWithMine();

    expect(within(mineCard).getByRole("button", { name: "削除" })).toBeEnabled();
    expect(within(othersCard).queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
  });

  it("確認でキャンセルしたら API を呼ばない", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(false);
    const { mineCard } = await renderWithMine();

    await user.click(within(mineCard).getByRole("button", { name: "削除" }));

    expect(mockedConfirm).toHaveBeenCalledExactlyOnceWith(
      "この投稿を削除しますか？元に戻せません。",
    );
    expect(mockedDeleteCatch).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(2);
  });

  it("OK → deleteCatch → 一覧から消え「削除しました。」。送っている間は押せない", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    let finish!: () => void;
    mockedDeleteCatch.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const { mineCard } = await renderWithMine();
    const button = within(mineCard).getByRole("button", { name: "削除" });

    await user.click(button);

    expect(mockedDeleteCatch).toHaveBeenCalledExactlyOnceWith(mine.id);
    expect(button).toBeDisabled();
    await act(async () => {
      finish();
      await Promise.resolve();
    });

    expect(screen.getByRole("status")).toHaveTextContent("削除しました。");
    // 押したボタンはカードごと消えるので、フォーカスは文言の枠に移す（body に落とさない）
    expect(screen.getByRole("status")).toHaveFocus();
    expect(cards()).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "釣り場1" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "釣り場2" })).toBeInTheDocument();
  });

  it("404 なら一覧から消し「見つかりません。」", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    mockedDeleteCatch.mockRejectedValue(new ApiError(404, "not_found"));
    const { mineCard } = await renderWithMine();

    await user.click(within(mineCard).getByRole("button", { name: "削除" }));

    expect(await screen.findByText("見つかりません。")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("見つかりません。");
    expect(screen.getByRole("status")).toHaveFocus();
    expect(cards()).toHaveLength(1);
  });

  it("続けて 2 件消すと、同じ「削除しました。」でも文言の中身を入れ替えて読み上げ直す", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    mockedDeleteCatch.mockResolvedValue(undefined);
    mockedFetchCatches.mockResolvedValue({
      status: "ok",
      catches: [mine, catchItem(3, { isMine: true }), others],
      nextCursor: null,
    });
    renderTimeline();
    await screen.findByRole("link", { name: "釣り場1" });
    const status = screen.getByRole("status");

    await user.click((screen.getAllByRole("button", { name: "削除" }) as [HTMLElement])[0]);
    await waitFor(() => {
      expect(cards()).toHaveLength(2);
    });
    const first = status.firstElementChild;
    expect(first).toHaveTextContent("削除しました。");
    expect(status).toHaveFocus();

    await user.click((screen.getAllByRole("button", { name: "削除" }) as [HTMLElement])[0]);
    await waitFor(() => {
      expect(cards()).toHaveLength(1);
    });
    // 同じ文言でも、前とは別の要素に入れ替わる（読み上げの仕組みが変化に気づく）
    expect(status.firstElementChild).not.toBe(first);
    expect(status.firstElementChild).toHaveTextContent("削除しました。");
    expect(status).toHaveTextContent(/^削除しました。$/u);
    expect(status).toHaveFocus();
    expect(mockedDeleteCatch.mock.calls).toEqual([[mine.id], [uuid(3)]]);
  });

  it.each([
    ["403", new ApiError(403, "forbidden"), "この操作はできません。"],
    [
      "500",
      new ApiError(500, "internal"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
    [
      "通信の失敗",
      new TypeError("Failed to fetch"),
      "うまくいきませんでした。時間をおいてもう一度お試しください。",
    ],
  ])("%s なら投稿を残し、文言を出して押せる状態に戻す", async (_name, error, message) => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    mockedDeleteCatch.mockRejectedValueOnce(error);
    const { mineCard } = await renderWithMine();
    const button = within(mineCard).getByRole("button", { name: "削除" });

    await user.click(button);

    expect(await within(mineCard).findByRole("alert")).toHaveTextContent(message);
    expect(button).toBeEnabled();
    expect(button).toHaveAccessibleDescription(message);
    expect(cards()).toHaveLength(2);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();

    // もう一度押すと、前の文言を消して送り直す
    mockedDeleteCatch.mockReturnValueOnce(new Promise<void>(() => undefined));
    await user.click(button);
    expect(within(mineCard).queryByRole("alert")).not.toBeInTheDocument();
    expect(mockedDeleteCatch).toHaveBeenCalledTimes(2);
  });

  it("401 なら /login に移る", async () => {
    const user = userEvent.setup();
    mockedConfirm.mockReturnValue(true);
    mockedDeleteCatch.mockRejectedValue(new ApiError(401, "unauthorized"));
    const { mineCard } = await renderWithMine();

    await user.click(within(mineCard).getByRole("button", { name: "削除" }));

    expect(await screen.findByText("login page")).toBeInTheDocument();
  });
});
