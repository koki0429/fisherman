import { useState } from "react";
import { Link } from "react-router";
import type { AdminReportItem, ReportTargetState } from "../../shared/api";
import { formatManilaDateTime } from "../../shared/date";
import { fetchAdminReports } from "../api";
import { LoadMore } from "../components/LoadMore";
import { VisibilityToggle } from "../components/VisibilityToggle";
import { usePagedList, type Page } from "../hooks/usePagedList";
import { t } from "../i18n";
import { reportReasonLabel, targetStateLabel } from "../i18n/labels";

// API-060 の 1 ページ（20 件。新しい順）
async function fetchReportsPage(cursor: string | null): Promise<Page<AdminReportItem>> {
  const response = await fetchAdminReports(cursor);
  return { items: response.reports, nextCursor: response.nextCursor };
}

// この画面で切り替えた非表示（対象の ID → 非表示か）。読み終えた行と、あとから読む行の両方に効かせる
type Overrides = ReadonlyMap<string, boolean>;

interface RowView {
  targetState: ReportTargetState;
  spotHidden: boolean;
}

// 1 行の今の状態。この画面で切り替えたものは、同じ対象のほかの行にもそろえる（§4.7.2）。
// 釣り場を切り替えたときは、その釣り場の釣果への通報の行の「釣り場が非表示」も変わる
function rowView(report: AdminReportItem, catches: Overrides, spots: Overrides): RowView {
  const spotHidden = spots.get(report.spot.id) ?? report.spotHidden;
  if (report.targetType === "spot") {
    return { targetState: spotHidden ? "hidden" : "visible", spotHidden };
  }
  if (report.targetState === "deleted") {
    return { targetState: "deleted", spotHidden };
  }
  const hidden = catches.get(report.targetId) ?? report.targetState === "hidden";
  return { targetState: hidden ? "hidden" : "visible", spotHidden };
}

// メモ・本文の改行をそのまま出し、長い URL などを折り返す（文字としてだけ出す）
const textStyle = { whiteSpace: "pre-wrap" } as const;
const cardStyle = { overflowWrap: "anywhere" } as const;

// SCR-14 通報の一覧（詳細設計 features.md §2.1 #55・§3.5・§4.6.5・§4.7.2。FR-030・FR-032）。運営者だけ
// （門番 RequireAdmin。App.tsx）。新しい順に 20 件ずつ。対象が削除済みでなければ「非表示にする／表示に戻す」。
// 対応状況の変更は FR-031（対象外）
export function AdminReportsPage() {
  const list = usePagedList(fetchReportsPage);
  const [catchOverrides, setCatchOverrides] = useState<Overrides>(new Map());
  const [spotOverrides, setSpotOverrides] = useState<Overrides>(new Map());

  const changed = (report: AdminReportItem, hidden: boolean) => {
    const update = (current: Overrides) => new Map(current).set(report.targetId, hidden);
    if (report.targetType === "catch") {
      setCatchOverrides(update);
    } else {
      setSpotOverrides(update);
    }
  };

  return (
    <>
      <h1>{t("adminReportsTitle")}</h1>
      {!list.hasMore && list.items.length === 0 && <p>{t("adminReportsEmpty")}</p>}
      {list.items.map((report) => {
        const view = rowView(report, catchOverrides, spotOverrides);
        return (
          <article key={report.id} style={cardStyle}>
            <h2>
              {t(report.targetType === "catch" ? "adminTargetCatch" : "adminTargetSpot")}
              {": "}
              <Link to={`/spots/${report.spot.id}`}>{report.spot.name}</Link>
            </h2>
            <p>{t(targetStateLabel[view.targetState])}</p>
            {report.targetType === "catch" && view.spotHidden && <p>{t("spotHiddenBadge")}</p>}
            <dl>
              <dt>{t("adminReportedAt")}</dt>
              <dd>
                <time dateTime={new Date(report.createdAt).toISOString()}>
                  {formatManilaDateTime(report.createdAt)}
                </time>
              </dd>
              <dt>{t("reportReasonLabel")}</dt>
              <dd>{t(reportReasonLabel[report.reason])}</dd>
              {report.memo !== null && (
                <>
                  <dt>{t("adminReportMemo")}</dt>
                  <dd style={textStyle}>{report.memo}</dd>
                </>
              )}
              <dt>{t("adminReporter")}</dt>
              <dd>{report.reporterName ?? t("deletedMember")}</dd>
            </dl>
            {report.catch !== null && (
              <dl>
                <dt>{t("catchCaughtOnLabel")}</dt>
                <dd>{report.catch.caughtOn}</dd>
                {report.catch.species !== null && (
                  <>
                    <dt>{t("catchSpeciesLabel")}</dt>
                    <dd>{report.catch.species}</dd>
                  </>
                )}
                {report.catch.body !== null && (
                  <>
                    <dt>{t("catchBodyLabel")}</dt>
                    <dd style={textStyle}>{report.catch.body}</dd>
                  </>
                )}
                <dt>{t("adminCatchAuthor")}</dt>
                <dd>{report.catch.authorName ?? t("deletedMember")}</dd>
              </dl>
            )}
            {view.targetState !== "deleted" && (
              <VisibilityToggle
                targetType={report.targetType}
                targetId={report.targetId}
                hidden={view.targetState === "hidden"}
                onChange={(hidden) => {
                  changed(report, hidden);
                }}
              />
            )}
          </article>
        );
      })}
      <LoadMore status={list.status} hasMore={list.hasMore} onLoadMore={list.loadMore} />
    </>
  );
}
