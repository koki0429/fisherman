import { useId } from "react";
import type { ReactNode } from "react";
import type { SpotInfo } from "../../shared/api";
import { normalizeSnsUrl } from "../../shared/validation/sns-url";
import { t, type MessageKey } from "../i18n";
import { infoSourceLabel } from "../i18n/labels";

interface SpotInfoViewProps {
  // 見出し（「料金」か「釣りの可否」）
  title: MessageKey;
  // 値の文言（feeStatusLabel・fishingStatusLabel で選んだもの）
  statusLabel: MessageKey;
  // メモ・内容の項目の名前
  noteLabel: MessageKey;
  info: SpotInfo<string>;
}

// 長い URL などが、スマホの幅からはみ出さないように折り返す
const sectionStyle = { overflowWrap: "anywhere" } as const;
// 釣りの可否の内容は複数行（改行をそのまま、文字としてだけ出す）
const noteStyle = { whiteSpace: "pre-wrap" } as const;

// 元の投稿へのリンク。表示の前にも SNS の URL の条件を通し、通らない値（DB を直接変えたなど）は
// リンクにせず文字としてだけ出す（二重の守り。features.md §4.3・§10.2 P-F10）
function SnsSource({ url }: { url: string }) {
  const result = normalizeSnsUrl(url);
  if (!result.ok) {
    return <span>{url}</span>;
  }
  return (
    <a href={result.value} target="_blank" rel="noopener noreferrer">
      {t("snsLink")}
    </a>
  );
}

// 料金・釣りの可否のどちらか 1 つの表示（詳細設計 features.md §2.1 #49・§4.7.2。SCR-07）。
// 値（「未確認」もそのまま出す）と、未確認以外のときはメモ・内容、情報源と補足、確認日、入力したメンバー。
// 情報源が SNS なら「SNS の情報」の印と、元の投稿へのリンク（新しいタブ。FR-026）
export function SpotInfoView({ title, statusLabel, noteLabel, info }: SpotInfoViewProps) {
  const headingId = useId();
  const known = info.status !== "unknown";
  // 情報源は未確認のとき空なので、SNS なら未確認以外
  const isSns = info.source === "sns";

  // 未確認以外のときに出す行。値のない行（null）は出さない
  const rows: [MessageKey, ReactNode][] = known
    ? [
        [noteLabel, info.note && <span style={noteStyle}>{info.note}</span>],
        ["sourceLabel", info.source && t(infoSourceLabel[info.source])],
        ["sourceNoteLabel", info.sourceNote],
        ["sourceUrlLabel", isSns && info.sourceUrl && <SnsSource url={info.sourceUrl} />],
        ["checkedOnLabel", info.checkedOn],
        // 入力したメンバー。退会して行がないときは null（U-02）
        ["updatedByLabel", info.updatedByName ?? t("deletedMember")],
      ]
    : [];

  return (
    <section aria-labelledby={headingId} style={sectionStyle}>
      <h2 id={headingId}>{t(title)}</h2>
      <p>
        {t(statusLabel)}
        {isSns && (
          <>
            {" "}
            <span>{t("snsBadge")}</span>
          </>
        )}
      </p>
      {known && (
        <dl>
          {rows
            .filter(([, value]) => Boolean(value))
            .map(([label, value]) => (
              <div key={label}>
                <dt>{t(label)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
      )}
    </section>
  );
}
