import { useId, useState } from "react";
import { Link } from "react-router";
import type { CatchItem } from "../../shared/api";
import { formatManilaDateTime } from "../../shared/date";
import { ApiError, deleteCatch } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { confirmAction } from "../dialogs";
import { t, type MessageKey } from "../i18n";

interface CatchCardProps {
  item: CatchItem;
  // 一覧から除くとき（削除した・すでになかった）。message は一覧の側に出す文言
  onRemoved: (id: string, message: MessageKey) => void;
}

// 長い URL や英数字の続く釣り場の名前・本文が、スマホの幅からはみ出さないように折り返す（子の要素にも効く）
const cardStyle = { overflowWrap: "anywhere" } as const;
// 本文の改行をそのまま出す（文字としてだけ出す。HTML として解釈しない。§4.7.2）
const bodyStyle = { whiteSpace: "pre-wrap" } as const;

// 釣果 1 件の表示（詳細設計 features.md §2.1 #35・§4.7.2。SCR-04 と SCR-07 で使う）。
// 自分の投稿には「削除」を出す（§3.4）。削除して一覧から消えたとき、フォーカスは一覧の側（onRemoved を
// 受けた画面）が移す（ボタンがカードごと消えるため）。通報と運営者の非表示の切り替えは F9 で足す
export function CatchCard({ item, onRemoved }: CatchCardProps) {
  const { handleApiError } = useAuth();
  const [pending, setPending] = useState(false);
  // カードが残るときの失敗（403・そのほか）の文言
  const [error, setError] = useState<MessageKey | null>(null);
  const errorId = `${useId()}-error`;

  const remove = () => {
    if (!confirmAction(t("catchDeleteConfirm"))) {
      return;
    }
    setPending(true);
    setError(null);
    deleteCatch(item.id).then(
      () => {
        onRemoved(item.id, "catchDeleted");
      },
      (reason: unknown) => {
        setPending(false);
        if (reason instanceof ApiError && reason.status === 404) {
          // すでに消された・非表示にされた
          onRemoved(item.id, "errorNotFound");
          return;
        }
        if (reason instanceof ApiError && reason.status === 403) {
          setError("errorForbidden");
          return;
        }
        try {
          // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
          handleApiError(reason);
        } catch {
          setError("errorUnknown");
        }
      },
    );
  };

  return (
    <article style={cardStyle}>
      <h2>
        <Link to={`/spots/${item.spot.id}`}>{item.spot.name}</Link>
      </h2>
      <p>{item.authorName ?? t("deletedMember")}</p>
      <dl>
        <dt>{t("catchCaughtOnLabel")}</dt>
        <dd>{item.caughtOn}</dd>
        {item.species !== null && (
          <>
            <dt>{t("catchSpeciesLabel")}</dt>
            <dd>{item.species}</dd>
          </>
        )}
        {item.sizeText !== null && (
          <>
            <dt>{t("catchSizeLabel")}</dt>
            <dd>{item.sizeText}</dd>
          </>
        )}
        {item.count !== null && (
          <>
            <dt>{t("catchCountLabel")}</dt>
            <dd>{item.count}</dd>
          </>
        )}
      </dl>
      {item.body !== null && <p style={bodyStyle}>{item.body}</p>}
      <p>
        {t("catchPostedAt")}{" "}
        <time dateTime={new Date(item.createdAt).toISOString()}>
          {formatManilaDateTime(item.createdAt)}
        </time>
      </p>
      {item.isMine && (
        <button
          type="button"
          disabled={pending}
          aria-describedby={error ? errorId : undefined}
          onClick={remove}
        >
          {t("catchDelete")}
        </button>
      )}
      {error && (
        <p id={errorId} role="alert">
          {t(error)}
        </p>
      )}
    </article>
  );
}
