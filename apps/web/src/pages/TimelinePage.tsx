import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { CatchItem } from "../../shared/api";
import { fetchCatches } from "../api";
import { CatchCard } from "../components/CatchCard";
import { LoadMore } from "../components/LoadMore";
import { usePagedList, type Page } from "../hooks/usePagedList";
import { t, type MessageKey } from "../i18n";

// API-020 の 1 ページ（20 件。新しい順）
async function fetchTimelinePage(cursor: string | null): Promise<Page<CatchItem>> {
  const response = await fetchCatches({ cursor });
  return { items: response.catches, nextCursor: response.nextCursor };
}

// SCR-04 タイムライン（詳細設計 features.md §2.1 #36・§3.3・§4.7.2）。開くたびに 1 ページ目から読む
// （投稿したあと、すぐ一番上に出る。FR-010）。下まで来たら次の 20 件を読む（FR-013）
export function TimelinePage() {
  const list = usePagedList(fetchTimelinePage);
  // 削除したあとの文言（カードは一覧から消えるので、一覧の側に出す）。count は何回目か
  // （続けて同じ文言になっても、中身を入れ替えて読み上げ直すため）
  const [notice, setNotice] = useState<{ message: MessageKey; count: number } | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  const removed = (id: string, message: MessageKey) => {
    list.remove(id);
    setNotice((current) => ({ message, count: (current?.count ?? 0) + 1 }));
  };

  useEffect(() => {
    // 押したボタンはカードごと消えるので、フォーカスが body に落ちないよう、文言の枠に移す
    if (notice) {
      statusRef.current?.focus();
    }
  }, [notice]);

  return (
    <>
      <h1>{t("timelineTitle")}</h1>
      <p role="status" tabIndex={-1} ref={statusRef}>
        {notice && <span key={notice.count}>{t(notice.message)}</span>}
      </p>
      {!list.hasMore && list.items.length === 0 && (
        <p>
          {t("timelineEmpty")} <Link to="/catches/new">{t("navPostCatch")}</Link>
        </p>
      )}
      {list.items.map((item) => (
        <CatchCard key={item.id} item={item} onRemoved={removed} />
      ))}
      <LoadMore status={list.status} hasMore={list.hasMore} onLoadMore={list.loadMore} />
    </>
  );
}
