import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/AuthProvider";

// 「続きの印」の一覧を読む共通の仕組み（詳細設計 features.md §2.1 #33・§3.3・§4.1）。
// 最初の読み込み・続きの読み込み・読み直し・エラーを受け持つ。画面は中身（items）と状態を描くだけにする。

// 1 ページ分。nextCursor は最後のページで null（画面は中身を読まず、そのまま次の要求に渡す）
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

// cursor が null なら 1 ページ目
export type FetchPage<T> = (cursor: string | null) => Promise<Page<T>>;

// loading: 読み込み中（最初のページも続きも）、idle: 読み終えた、error: 読めなかった（もう一度押せる）
export type PagedStatus = "loading" | "idle" | "error";

export interface PagedList<T> {
  items: T[];
  status: PagedStatus;
  // 続きがあるか（最初のページを読む前と、読めなかったときも true。もう一度読めるように）
  hasMore: boolean;
  // 続きを読む。読み込み中は何もしない（2 回目を呼ばない）
  loadMore: () => void;
  // 1 ページ目から読み直す
  reload: () => void;
  // 1 件を一覧から除く（削除したとき）
  remove: (id: string) => void;
}

interface PagedState<T> {
  items: T[];
  status: PagedStatus;
  hasMore: boolean;
}

function initialState<T>(): PagedState<T> {
  return { items: [], status: "loading", hasMore: true };
}

// 一覧を読む。fetchPage は描くたびに替わってもよい（最後に渡されたものを使う）。
// エラーは handleApiError に渡し（401 → /login、同意前 → /welcome）、それ以外は status: "error" にする
export function usePagedList<T extends { id: string }>(fetchPage: FetchPage<T>): PagedList<T> {
  const { handleApiError } = useAuth();
  const [state, setState] = useState<PagedState<T>>(initialState);
  // 描くたびに替わる値は ref に置き、loadMore などを作り直さない（作り直すと最初の読み込みが繰り返されるため）
  const fetchRef = useRef(fetchPage);
  const handleErrorRef = useRef(handleApiError);
  // 次に読む続きの印
  const cursorRef = useRef<string | null>(null);
  // 読み込み中か（同じ描画の間に 2 回呼ばれても、2 回目を送らない）
  const busyRef = useRef(false);
  // 最後に始めた読み込みの番号。読み直しの前に始めた読み込みの結果は捨てる
  const generationRef = useRef(0);

  useEffect(() => {
    fetchRef.current = fetchPage;
    handleErrorRef.current = handleApiError;
  });

  const load = useCallback((reset: boolean) => {
    if (busyRef.current && !reset) {
      return;
    }
    generationRef.current += 1;
    const generation = generationRef.current;
    busyRef.current = true;
    if (reset) {
      cursorRef.current = null;
    }
    setState((current) => (reset ? initialState() : { ...current, status: "loading" }));
    fetchRef.current(cursorRef.current).then(
      (page) => {
        if (generation !== generationRef.current) {
          return;
        }
        busyRef.current = false;
        cursorRef.current = page.nextCursor;
        setState((current) => ({
          items: [...current.items, ...page.items],
          status: "idle",
          hasMore: page.nextCursor !== null,
        }));
      },
      (error: unknown) => {
        if (generation !== generationRef.current) {
          return;
        }
        busyRef.current = false;
        try {
          // 401・同意前は画面を移す。ほかは投げ直されるので、ここで「読めなかった」にする
          handleErrorRef.current(error);
        } catch {
          setState((current) => ({ ...current, status: "error" }));
        }
      },
    );
  }, []);

  const loadMore = useCallback(() => {
    load(false);
  }, [load]);

  const reload = useCallback(() => {
    load(true);
  }, [load]);

  const remove = useCallback((id: string) => {
    setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== id) }));
  }, []);

  useEffect(() => {
    // 最初のページ。StrictMode で 2 回呼ばれても、読み込み中なので 2 回目は送らない
    loadMore();
  }, [loadMore]);

  return { ...state, loadMore, reload, remove };
}
