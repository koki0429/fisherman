import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { AuthProvider } from "../auth/AuthProvider";
import { LoadMore } from "../components/LoadMore";
import { usePagedList, type FetchPage, type Page } from "./usePagedList";

// UT-FT-110: usePagedList・LoadMore（詳細設計 features.md §2.1 #33・#34・§4.7.2・§7）

interface Item {
  id: string;
  name: string;
}

function items(...names: string[]): Item[] {
  return names.map((name) => ({ id: name, name }));
}

// 結果をテストから決める Promise
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((resolveFn, rejectFn) => {
    resolve = resolveFn;
    reject = rejectFn;
  });
  return { promise, resolve, reject };
}

// IntersectionObserver の偽物。作られたものを記録し、交差をテストから起こす
class FakeObserver {
  static instances: FakeObserver[] = [];
  readonly observed: Element[] = [];
  disconnected = false;
  private readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeObserver.instances.push(this);
  }

  observe(element: Element) {
    this.observed.push(element);
  }

  disconnect() {
    this.disconnected = true;
  }

  trigger(...isIntersecting: boolean[]) {
    this.callback(
      isIntersecting.map((value) => ({ isIntersecting: value }) as IntersectionObserverEntry),
      this as unknown as IntersectionObserver,
    );
  }

  // 今つながっている（disconnect していない）もの
  static active(): FakeObserver[] {
    return FakeObserver.instances.filter((observer) => !observer.disconnected);
  }
}

function useFakeObserver() {
  FakeObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
}

// LoadMore が IntersectionObserver をつなぐまで待ち、つながっている 1 つを返す。
// つなぐのは描画のあとの useEffect なので、「もっと見る」が DOM に出た時点ではまだつながっていないことがある
// （findByRole は DOM の変化で解決し、useEffect は React が別のタスクで動かすため。負荷のときに順番が入れ替わる）
async function activeObserver(): Promise<FakeObserver> {
  return waitFor(() => {
    const active = FakeObserver.active();
    expect(active).toHaveLength(1);
    const [observer] = active;
    if (!observer) {
      throw new Error("IntersectionObserver がつながっていない");
    }
    return observer;
  });
}

function Harness({ fetchPage }: { fetchPage: FetchPage<Item> }) {
  const list = usePagedList(fetchPage);
  return (
    <>
      <output data-testid="status">{list.status}</output>
      <output data-testid="hasMore">{String(list.hasMore)}</output>
      <ul>
        {list.items.map((item) => (
          <li key={item.id}>{item.name}</li>
        ))}
      </ul>
      <button type="button" onClick={list.reload}>
        reload
      </button>
      <button type="button" onClick={list.loadMore}>
        load directly
      </button>
      <button
        type="button"
        onClick={() => {
          list.remove("b");
        }}
      >
        remove b
      </button>
      <LoadMore status={list.status} hasMore={list.hasMore} onLoadMore={list.loadMore} />
    </>
  );
}

function PathProbe() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

function renderHarness(fetchPage: FetchPage<Item>) {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <AuthProvider>
        <PathProbe />
        <Routes>
          <Route path="/" element={<Harness fetchPage={fetchPage} />} />
          <Route path="/login" element={<p>login page</p>} />
          <Route path="/welcome" element={<p>welcome page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function shownItems() {
  return screen.queryAllByRole("listitem").map((item) => item.textContent);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("UT-FT-110: usePagedList と LoadMore", () => {
  it("1 ページ目を cursor null で読み、続きを下に足し、最後のページでボタンを消す", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("IntersectionObserver", undefined);
    const page2 = deferred<Page<Item>>();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockResolvedValueOnce({ items: items("a", "b"), nextCursor: "c1" })
      .mockReturnValueOnce(page2.promise);
    renderHarness(fetchPage);

    // 読み込み中は「読み込み中…」で押せない
    expect(screen.getByRole("button", { name: "読み込み中…" })).toBeDisabled();
    expect(await screen.findByRole("button", { name: "もっと見る" })).toBeEnabled();
    expect(shownItems()).toEqual(["a", "b"]);
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(null);
    expect(screen.getByTestId("status")).toHaveTextContent("idle");
    expect(screen.getByTestId("hasMore")).toHaveTextContent("true");

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    expect(fetchPage).toHaveBeenLastCalledWith("c1");
    expect(screen.getByRole("button", { name: "読み込み中…" })).toBeDisabled();
    expect(screen.getByTestId("status")).toHaveTextContent("loading");
    // 読み込み中も、読み終えた分は出したまま
    expect(shownItems()).toEqual(["a", "b"]);

    await act(async () => {
      page2.resolve({ items: items("c"), nextCursor: null });
      await page2.promise;
    });

    expect(shownItems()).toEqual(["a", "b", "c"]);
    expect(screen.getByTestId("hasMore")).toHaveTextContent("false");
    expect(screen.queryByRole("button", { name: "もっと見る" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "読み込み中…" })).not.toBeInTheDocument();
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("続きが読めなかったら「読み込めませんでした。」とボタンを出し、押すと同じ続きの印で読み直す", async () => {
    const user = userEvent.setup();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockResolvedValueOnce({ items: items("a"), nextCursor: "c1" })
      .mockRejectedValueOnce(new ApiError(500, "internal"))
      .mockResolvedValueOnce({ items: items("b"), nextCursor: null });
    renderHarness(fetchPage);
    await user.click(await screen.findByRole("button", { name: "もっと見る" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
    expect(screen.getByTestId("status")).toHaveTextContent("error");
    expect(shownItems()).toEqual(["a"]);

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    expect(await screen.findByText("b")).toBeInTheDocument();
    expect(fetchPage.mock.calls).toEqual([[null], ["c1"], ["c1"]]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("1 ページ目が読めなかった（通信の失敗）ときも、ボタンで 1 ページ目から読み直せる", async () => {
    const user = userEvent.setup();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ items: [], nextCursor: null });
    renderHarness(fetchPage);

    expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
    expect(screen.getByTestId("hasMore")).toHaveTextContent("true");

    await user.click(screen.getByRole("button", { name: "もっと見る" }));

    expect(await screen.findByTestId("hasMore")).toHaveTextContent("false");
    expect(fetchPage.mock.calls).toEqual([[null], [null]]);
    expect(screen.getByTestId("status")).toHaveTextContent("idle");
  });

  it.each([
    ["401", new ApiError(401, "unauthorized"), "/login", "login page"],
    ["同意前", new ApiError(403, "onboarding_required"), "/welcome", "welcome page"],
  ])(
    "%s は handleApiError で画面を移す（読めなかった表示にしない）",
    async (_name, error, path, page) => {
      const fetchPage = vi.fn<FetchPage<Item>>().mockRejectedValue(error);
      renderHarness(fetchPage);

      expect(await screen.findByText(page)).toBeInTheDocument();
      expect(screen.getByTestId("path")).toHaveTextContent(path);
      expect(screen.queryByText("読み込めませんでした。")).not.toBeInTheDocument();
    },
  );

  it("remove で 1 件を一覧から除く", async () => {
    const user = userEvent.setup();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockResolvedValue({ items: items("a", "b", "c"), nextCursor: null });
    renderHarness(fetchPage);
    expect(await screen.findByText("b")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "remove b" }));

    expect(shownItems()).toEqual(["a", "c"]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("reload で一覧を空にして 1 ページ目から読み直す", async () => {
    const user = userEvent.setup();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockResolvedValueOnce({ items: items("a"), nextCursor: "c1" })
      .mockResolvedValueOnce({ items: items("b"), nextCursor: "c2" })
      .mockResolvedValueOnce({ items: items("new"), nextCursor: "c9" })
      .mockResolvedValueOnce({ items: items("next"), nextCursor: null });
    renderHarness(fetchPage);
    await user.click(await screen.findByRole("button", { name: "もっと見る" }));
    expect(await screen.findByText("b")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "reload" }));

    expect(await screen.findByText("new")).toBeInTheDocument();
    expect(shownItems()).toEqual(["new"]);
    // 読み直したあとの続きは、新しい続きの印で読む
    await user.click(screen.getByRole("button", { name: "もっと見る" }));
    expect(await screen.findByText("next")).toBeInTheDocument();
    expect(fetchPage.mock.calls).toEqual([[null], ["c1"], [null], ["c9"]]);
  });

  it.each([
    [
      "成功",
      (page: ReturnType<typeof deferred<Page<Item>>>) => {
        page.resolve({ items: items("old"), nextCursor: "old-cursor" });
      },
    ],
    [
      "失敗",
      (page: ReturnType<typeof deferred<Page<Item>>>) => {
        page.reject(new ApiError(500, "internal"));
      },
    ],
  ])("読み直しの前に始めた読み込みの結果（%s）は捨てる", async (_name, finish) => {
    const user = userEvent.setup();
    const oldPage = deferred<Page<Item>>();
    const newPage = deferred<Page<Item>>();
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockReturnValueOnce(oldPage.promise)
      .mockReturnValueOnce(newPage.promise)
      .mockResolvedValue({ items: [], nextCursor: null });
    renderHarness(fetchPage);

    await user.click(screen.getByRole("button", { name: "reload" }));
    await act(async () => {
      newPage.resolve({ items: items("new"), nextCursor: "new-cursor" });
      await newPage.promise;
    });
    await act(async () => {
      finish(oldPage);
      await oldPage.promise.catch(() => undefined);
    });

    expect(shownItems()).toEqual(["new"]);
    expect(screen.getByTestId("status")).toHaveTextContent("idle");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    // 続きは新しい読み込みの続きの印で読む
    await user.click(screen.getByRole("button", { name: "もっと見る" }));
    expect(fetchPage).toHaveBeenLastCalledWith("new-cursor");
  });

  it("読み込み中に loadMore を呼んでも 2 回目を送らない", async () => {
    const user = userEvent.setup();
    const page1 = deferred<Page<Item>>();
    const fetchPage = vi.fn<FetchPage<Item>>().mockReturnValueOnce(page1.promise);
    renderHarness(fetchPage);

    await user.click(screen.getByRole("button", { name: "load directly" }));

    expect(fetchPage).toHaveBeenCalledTimes(1);
    await act(async () => {
      page1.resolve({ items: items("a"), nextCursor: null });
      await page1.promise;
    });
    expect(shownItems()).toEqual(["a"]);
  });

  describe("IntersectionObserver があるとき", () => {
    it("ボタンが画面に入ったら自動で続きを読む。読み込み中は 2 回目を呼ばない", async () => {
      useFakeObserver();
      const page2 = deferred<Page<Item>>();
      const fetchPage = vi
        .fn<FetchPage<Item>>()
        .mockResolvedValueOnce({ items: items("a"), nextCursor: "c1" })
        .mockReturnValueOnce(page2.promise);
      renderHarness(fetchPage);
      const button = await screen.findByRole("button", { name: "もっと見る" });

      // 読み込み中（1 ページ目）はつながない。読み終えたら、ボタンを 1 つだけ見る
      const observer = await activeObserver();
      expect(observer.observed).toEqual([button]);

      // 画面に入っていない知らせでは読まない
      act(() => {
        observer.trigger(false);
      });
      expect(fetchPage).toHaveBeenCalledTimes(1);

      // 同じ知らせが続けて 2 回来ても、送るのは 1 回だけ
      act(() => {
        observer.trigger(false, true);
        observer.trigger(true);
      });
      expect(fetchPage.mock.calls).toEqual([[null], ["c1"]]);
      // 読み込み中は見るのをやめる
      expect(FakeObserver.active()).toHaveLength(0);

      await act(async () => {
        page2.resolve({ items: items("b"), nextCursor: null });
        await page2.promise;
      });
      expect(shownItems()).toEqual(["a", "b"]);
      expect(FakeObserver.active()).toHaveLength(0);
    });

    it("読めなかったときは自動で押さない（失敗を繰り返さない）", async () => {
      useFakeObserver();
      const fetchPage = vi
        .fn<FetchPage<Item>>()
        .mockResolvedValueOnce({ items: items("a"), nextCursor: "c1" })
        .mockRejectedValueOnce(new ApiError(500, "internal"));
      renderHarness(fetchPage);
      await screen.findByRole("button", { name: "もっと見る" });
      const observer = await activeObserver();

      act(() => {
        observer.trigger(true);
      });

      expect(await screen.findByRole("alert")).toHaveTextContent("読み込めませんでした。");
      expect(FakeObserver.active()).toHaveLength(0);
      expect(fetchPage).toHaveBeenCalledTimes(2);
    });

    it("LoadMore を読み終えた状態で描くと、描いたボタンを見る", () => {
      useFakeObserver();
      const onLoadMore = vi.fn();

      render(<LoadMore status="idle" hasMore onLoadMore={onLoadMore} />);

      const button = screen.getByRole("button", { name: "もっと見る" });
      expect(FakeObserver.active().flatMap((observer) => observer.observed)).toEqual([button]);
      act(() => {
        FakeObserver.active()[0]?.trigger(true);
      });
      expect(onLoadMore).toHaveBeenCalledTimes(1);
    });
  });

  it("IntersectionObserver がないときはボタンだけ（自動では読まない）", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const fetchPage = vi
      .fn<FetchPage<Item>>()
      .mockResolvedValue({ items: items("a"), nextCursor: "c1" });
    renderHarness(fetchPage);

    expect(await screen.findByRole("button", { name: "もっと見る" })).toBeEnabled();
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("LoadMore は続きがなければ何も出さない", () => {
    const { container } = render(<LoadMore status="idle" hasMore={false} onLoadMore={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });
});
