import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import type { CatchItem, SpotChangeItem, SpotDetailResponse } from "../../shared/api";
import { formatManilaDateTime } from "../../shared/date";
import { SPOT_CHANGE_FIELDS, type SpotChangeRecordField } from "../../shared/domain";
import { readField } from "../../shared/validation/fields";
import { ApiError, fetchCatches, fetchSpot, fetchSpotChanges } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { CatchCard } from "../components/CatchCard";
import { LoadMore } from "../components/LoadMore";
import { ReportDialog } from "../components/ReportDialog";
import { SpotInfoView } from "../components/SpotInfoView";
import { VisibilityToggle } from "../components/VisibilityToggle";
import { usePagedList } from "../hooks/usePagedList";
import { t, type MessageKey } from "../i18n";
import {
  feeStatusLabel,
  fishingStatusLabel,
  infoSourceLabel,
  spotChangeFieldLabel,
} from "../i18n/labels";

type Spot = SpotDetailResponse["spot"];

type SpotState =
  | { status: "loading" }
  | { status: "ready"; spot: Spot }
  | { status: "notFound" }
  | { status: "error" };

// 変更履歴の値のうち、値の一覧（記号）のもの。文字に置き換えて出す（§4.7.2）。
// Map にして、"toString" などのプロトタイプの名前の値を文言と取り違えないようにする
const feeStatusMap = new Map<string, MessageKey>(Object.entries(feeStatusLabel));
const fishingStatusMap = new Map<string, MessageKey>(Object.entries(fishingStatusLabel));
const infoSourceMap = new Map<string, MessageKey>(Object.entries(infoSourceLabel));
const valueLabels: Partial<Record<SpotChangeRecordField, ReadonlyMap<string, MessageKey>>> = {
  fee_status: feeStatusMap,
  fishing_status: fishingStatusMap,
  fee_source: infoSourceMap,
  fishing_source: infoSourceMap,
};

// 変更履歴の 1 つの値の表示。空は「（なし）」、値の一覧は文字。URL などは文字としてだけ出す（リンクにしない。§4.3）
function changeValue(field: SpotChangeRecordField, value: string | null): string {
  if (value === null) {
    return t("emptyValue");
  }
  const label = valueLabels[field]?.get(value);
  return label === undefined ? value : t(label);
}

// 同じ日時の行（1 回の保存）の中の順番。登録の行を先に、ほかは SPOT_CHANGE_FIELDS の順（§4.4 API-034・§10.2 P-F13）
const CHANGE_ORDER: readonly SpotChangeRecordField[] = ["created", ...SPOT_CHANGE_FIELDS];

function fieldOrder(field: SpotChangeRecordField): number {
  return CHANGE_ORDER.indexOf(field);
}

// 新しい順。同じ日時の行は項目の順に並べ直す（ページをまたいだ行も、読み終えた全体で並べ直す）
function sortChanges(items: SpotChangeItem[]): SpotChangeItem[] {
  return [...items].sort(
    (a, b) => b.changedAt - a.changedAt || fieldOrder(a.field) - fieldOrder(b.field),
  );
}

// 変更の備考などの複数の値を折り返す
const changeStyle = { overflowWrap: "anywhere" } as const;

// この釣り場の釣果（API-020 の spotId。20 件ずつ）。spotHidden は今の釣り場の非表示（運営者がこの画面で
// 切り替えたら、読み終えた釣果の「釣り場が非表示」の印もそろえる。運営者以外には常に false）
function SpotCatches({ spotId, spotHidden }: { spotId: string; spotHidden: boolean }) {
  const list = usePagedList<CatchItem>(async (cursor) => {
    const response = await fetchCatches({ cursor, spotId });
    return { items: response.catches, nextCursor: response.nextCursor };
  });
  // 削除したあとの文言（カードは一覧から消えるので、一覧の側に出す。TimelinePage と同じ。§4.7.2）
  const [notice, setNotice] = useState<{ message: MessageKey; count: number } | null>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const titleId = useId();

  const removed = (id: string, message: MessageKey) => {
    list.remove(id);
    setNotice((current) => ({ message, count: (current?.count ?? 0) + 1 }));
  };

  useEffect(() => {
    if (notice) {
      statusRef.current?.focus();
    }
  }, [notice]);

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId}>{t("spotCatchesTitle")}</h2>
      <p role="status" tabIndex={-1} ref={statusRef}>
        {notice && <span key={notice.count}>{t(notice.message)}</span>}
      </p>
      {!list.hasMore && list.items.length === 0 && <p>{t("timelineEmpty")}</p>}
      {list.items.map((item) => (
        <CatchCard key={item.id} item={{ ...item, spotHidden }} onRemoved={removed} />
      ))}
      <LoadMore status={list.status} hasMore={list.hasMore} onLoadMore={list.loadMore} />
    </section>
  );
}

// 変更履歴（API-034。50 件ずつ）
function SpotChanges({ spotId }: { spotId: string }) {
  const list = usePagedList<SpotChangeItem>(async (cursor) => {
    const response = await fetchSpotChanges(spotId, cursor);
    return { items: response.changes, nextCursor: response.nextCursor };
  });
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} style={changeStyle}>
      <h2 id={titleId}>{t("spotChangesTitle")}</h2>
      {!list.hasMore && list.items.length === 0 && <p>{t("spotNoChanges")}</p>}
      {list.items.length > 0 && (
        <ul>
          {sortChanges(list.items).map((change) => (
            <li key={change.id}>
              <p>
                {t(spotChangeFieldLabel[change.field])}
                {": "}
                {changeValue(change.field, change.oldValue)}
                {" → "}
                {changeValue(change.field, change.newValue)}
              </p>
              {change.note !== null && (
                <p>
                  {t("changeNoteLabel")}
                  {": "}
                  {change.note}
                </p>
              )}
              <p>
                {change.changedByName ?? t("deletedMember")}{" "}
                <time dateTime={new Date(change.changedAt).toISOString()}>
                  {formatManilaDateTime(change.changedAt)}
                </time>
              </p>
            </li>
          ))}
        </ul>
      )}
      <LoadMore status={list.status} hasMore={list.hasMore} onLoadMore={list.loadMore} />
    </section>
  );
}

function SpotDetail({ id }: { id: string }) {
  const { handleApiError } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState<SpotState>({ status: "loading" });
  // 編集で変わった項目がなかったとき、SCR-09 から移るときに渡される印（「変更はありません。」を出す。§4.7.2）。
  // 最初の描画の値を取っておく（下で履歴の印を消したあとも出し続ける）
  const [noChange] = useState(() => readField(location.state, "noChange") === true);
  const marked = readField(location.state, "noChange") === true;
  const ready = state.status === "ready";

  useEffect(() => {
    // 釣り場を出したら、履歴の印を消す（再読み込みや戻る操作で、また「変更はありません。」を出さない）。
    // 文言は印を消したあとの描画で、先に置いた空の role="status" に入る（中身ごと差し込むと読み上げられないことがある）
    if (ready && marked) {
      void navigate(location.pathname, { replace: true, state: null });
    }
  }, [ready, marked, navigate, location.pathname]);

  useEffect(() => {
    // アンマウント後に結果が届いても、React は状態の更新を無視するだけなので後始末は不要
    fetchSpot(id).then(
      (response) => {
        setState({ status: "ready", spot: response.spot });
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: "notFound" });
          return;
        }
        try {
          // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
          handleApiError(error);
        } catch {
          setState({ status: "error" });
        }
      },
    );
  }, [handleApiError, id]);

  if (state.status === "loading") {
    return <p role="status">{t("loading")}</p>;
  }
  if (state.status === "notFound") {
    return (
      <>
        <h1>{t("spotNotFound")}</h1>
        <p>
          <Link to="/map">{t("backToMap")}</Link>
        </p>
      </>
    );
  }
  if (state.status === "error") {
    return <p role="alert">{t("errorUnknown")}</p>;
  }

  const { spot } = state;
  return (
    <>
      <h1 style={changeStyle}>{spot.name}</h1>
      {spot.hidden && <p>{t("hiddenBadge")}</p>}
      {/* 通報（SCR-10）と、運営者の非表示の切り替え（F9）。非表示の釣り場（運営者だけが見る）は通報できない
          （API-050 が 400。§4.7.2） */}
      {!spot.hidden && <ReportDialog targetType="spot" targetId={spot.id} />}
      <VisibilityToggle
        targetType="spot"
        targetId={spot.id}
        hidden={spot.hidden}
        onChange={(hidden) => {
          setState({ status: "ready", spot: { ...spot, hidden } });
        }}
      />
      <p role="status">{noChange && !marked && <span>{t("spotNoChangeSaved")}</span>}</p>
      {/* FR-025: すべての釣り場の詳細に出す */}
      <p role="note">{t("spotDisclaimer")}</p>
      <SpotInfoView
        title="feeTitle"
        statusLabel={feeStatusLabel[spot.fee.status]}
        noteLabel="feeNoteLabel"
        info={spot.fee}
      />
      <SpotInfoView
        title="fishingTitle"
        statusLabel={fishingStatusLabel[spot.fishing.status]}
        noteLabel="fishingNoteLabel"
        info={spot.fishing}
      />
      <p>
        <Link to={`/spots/${spot.id}/edit`}>{t("spotEdit")}</Link>
      </p>
      <p>
        <Link to={`/catches/new?${new URLSearchParams({ spotId: spot.id }).toString()}`}>
          {t("spotPostCatch")}
        </Link>
      </p>
      <SpotCatches spotId={spot.id} spotHidden={spot.hidden} />
      <SpotChanges spotId={spot.id} />
    </>
  );
}

// SCR-07 釣り場の詳細（詳細設計 features.md §2.1 #50・§4.4・§4.7.2）。注意書き（FR-025）、料金・釣りの可否
// （FR-021〜023・026）、この釣り場の釣果、変更履歴（FR-024）。釣り場が変わったら作り直す（読み込みと一覧を残さない）
export function SpotDetailPage() {
  const id = String(useParams().id);
  return <SpotDetail key={id} id={id} />;
}
