import { useEffect, useState } from "react";
import type { PagedStatus } from "../hooks/usePagedList";
import { t } from "../i18n";

interface LoadMoreProps {
  status: PagedStatus;
  hasMore: boolean;
  onLoadMore: () => void;
}

// 「もっと見る」のボタン（詳細設計 features.md §2.1 #34・§4.7.2）。続きがあるときだけ出す。
// 読み込み中は「読み込み中…」で押せない。読めなかったら「読み込めませんでした。」とボタン（押すと読み直す）。
// IntersectionObserver があれば、ボタンが画面に入ったら自動で押す（読み終えた状態のときだけ。
// 読み込み中・読めなかったときは押さない。失敗を繰り返さないため）。ない環境ではボタンだけ
export function LoadMore({ status, hasMore, onLoadMore }: LoadMoreProps) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const active = hasMore && status === "idle";

  useEffect(() => {
    if (!active || button === null || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        onLoadMore();
      }
    });
    observer.observe(button);
    return () => {
      observer.disconnect();
    };
  }, [active, button, onLoadMore]);

  if (!hasMore) {
    return null;
  }
  return (
    <div>
      {status === "error" && <p role="alert">{t("loadFailed")}</p>}
      <button type="button" ref={setButton} disabled={status === "loading"} onClick={onLoadMore}>
        {status === "loading" ? t("loading") : t("loadMore")}
      </button>
    </div>
  );
}
