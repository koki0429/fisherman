import { useState } from "react";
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
  // 削除したあとの文言（カードは一覧から消えるので、一覧の側に出す）
  const [notice, setNotice] = useState<MessageKey | null>(null);

  const removed = (id: string, message: MessageKey) => {
    list.remove(id);
    setNotice(message);
  };

  return (
    <>
      <h1>{t("timelineTitle")}</h1>
      <p role="status">{notice && t(notice)}</p>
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
