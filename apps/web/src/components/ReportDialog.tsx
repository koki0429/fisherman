import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent, SubmitEvent } from "react";
import { REPORT_REASONS, type ReportReason, type ReportTargetType } from "../../shared/domain";
import {
  REPORT_MEMO_RULE,
  validateCreateReport,
  type CreateReportError,
  type CreateReportField,
} from "../../shared/validation/report";
import { ApiError, createReport } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey } from "../i18n";
import { reportReasonLabel } from "../i18n/labels";

interface ReportDialogProps {
  targetType: ReportTargetType;
  targetId: string;
}

// メモの規則の理由ごとの文言（§4.8 の「入力の理由」。メモは複数行の項目）
const memoErrorKeys: Record<CreateReportError, MessageKey> = {
  // メモは任意なので、通常は起きない
  required: "fieldRequired",
  // 画面は文字だけを送るので、通常は起きない（invalid_value は値の一覧の項目だけで起きる）
  invalid_type: "errorInvalidInput",
  invalid_value: "errorInvalidInput",
  invalid_char: "fieldInvalidCharMultiline",
  too_long: "fieldTooLong",
  too_many_bytes: "fieldTooManyBytes",
};

// 「通報」のボタンの説明（何を通報するか。SCR-04・SCR-07 で釣り場と釣果の「通報」が同じ名前で並ぶため）
const targetHelpKeys: Record<ReportTargetType, MessageKey> = {
  spot: "reportSpotHelp",
  catch: "reportCatchHelp",
};

type FieldErrors = Partial<Record<CreateReportField, CreateReportError>>;

// フォーカスを移す先（開いたとき・だめな項目・閉じたときの「通報」のボタン）。毎回新しいオブジェクトにして、
// 同じ先でも移し直す。最初の表示では移さない（null）
type FocusTarget = { to: "reason" | "memo" | "opener" } | null;

// SCR-10 通報（詳細設計 features.md §2.1 #53・§3.5・§4.2.5・§4.7.2。FR-030）。
// 「通報」のボタンと、そのすぐ下に開く囲み（role="dialog"）。理由（6 つから 1 つ、必須）とメモ（任意）を送る（API-050）。
// 開いたら最初の理由にフォーカス、キャンセル・Esc・送れたら閉じて「通報」のボタンにフォーカスを戻す。
// 送っている間は「通報」のボタン・キャンセルを押せず、Esc でも閉じない（失敗の文言を見せるため）。
// 「通報」のボタンには、何を通報するかの説明（aria-describedby）を付ける。
// 送れたら「通報しました。」を role="status" で出す（枠は最初に開いたときに置き、文言をあとから入れる）
export function ReportDialog({ targetType, targetId }: ReportDialogProps) {
  const { handleApiError } = useAuth();
  const [open, setOpen] = useState(false);
  // 一度でも開いたか（文言の枠を先に置くため。開く前は、カードごとに空の枠を置かない）
  const [opened, setOpened] = useState(false);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [memo, setMemo] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  // 送れたか（開き直したら消す。続けて送っても、文言を一度消してから入れるので読み上げ直す）
  const [done, setDone] = useState(false);
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (focusTarget?.to === "opener") {
      openerRef.current?.focus();
    } else if (focusTarget) {
      document.getElementById(`${id}-${focusTarget.to}`)?.focus();
    }
  }, [focusTarget, id]);

  const show = () => {
    setOpen(true);
    setOpened(true);
    setReason("");
    setMemo("");
    setErrors({});
    setSubmitError(null);
    setDone(false);
    setFocusTarget({ to: "reason" });
  };

  const close = () => {
    setOpen(false);
    setFocusTarget({ to: "opener" });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      // 送っている間は閉じない（閉じると失敗の文言が見えないまま消える）
      if (!pending) {
        close();
      }
    }
  };

  const fail = (error: unknown) => {
    setPending(false);
    if (error instanceof ApiError && error.status === 400) {
      // 対象が消された・非表示にされた（§4.2.5）
      setSubmitError("reportTargetGone");
      return;
    }
    try {
      // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
      handleApiError(error);
    } catch {
      setSubmitError("errorUnknown");
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const result = validateCreateReport({ targetType, targetId, reason, memo });
    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.targetType !== undefined || result.errors.targetId !== undefined) {
        // 対象の形が違う（画面が作る値なので、通常は起きない）
        setSubmitError("reportTargetGone");
      }
      if (result.errors.reason !== undefined) {
        setFocusTarget({ to: "reason" });
      } else if (result.errors.memo !== undefined) {
        setFocusTarget({ to: "memo" });
      }
      return;
    }
    setErrors({});
    setPending(true);
    createReport(result.value).then(() => {
      setPending(false);
      setDone(true);
      close();
    }, fail);
  };

  const titleId = `${id}-title`;
  const reasonErrorId = `${id}-reason-error`;
  const memoHelpId = `${id}-memo-help`;
  const memoErrorId = `${id}-memo-error`;
  const submitErrorId = `${id}-submit-error`;
  const openerHelpId = `${id}-opener-help`;

  return (
    <div>
      <button
        type="button"
        ref={openerRef}
        aria-expanded={open}
        aria-describedby={openerHelpId}
        disabled={pending}
        onClick={open ? close : show}
      >
        {t("reportButton")}
      </button>
      <span id={openerHelpId} hidden>
        {t(targetHelpKeys[targetType])}
      </span>
      {open && (
        <div role="dialog" aria-labelledby={titleId} onKeyDown={onKeyDown}>
          <h2 id={titleId}>{t("reportTitle")}</h2>
          {/* 規則は自分で確かめる（ブラウザの確かめは使わない） */}
          <form onSubmit={submit} noValidate>
            <fieldset
              aria-invalid={errors.reason !== undefined}
              aria-describedby={errors.reason === undefined ? undefined : reasonErrorId}
            >
              <legend>{t("reportReasonLabel")}</legend>
              {REPORT_REASONS.map((value, index) => (
                <p key={value}>
                  <input
                    type="radio"
                    // 最初の理由に、開いたときとだめなときのフォーカスを移す
                    id={index === 0 ? `${id}-reason` : `${id}-reason-${value}`}
                    name={`${id}-reason`}
                    value={value}
                    checked={reason === value}
                    onChange={() => {
                      setReason(value);
                    }}
                  />
                  <label htmlFor={index === 0 ? `${id}-reason` : `${id}-reason-${value}`}>
                    {t(reportReasonLabel[value])}
                  </label>
                </p>
              ))}
            </fieldset>
            {errors.reason !== undefined && (
              <p id={reasonErrorId} role="alert">
                {t("fieldSelectRequired")}
              </p>
            )}
            <p>
              <label htmlFor={`${id}-memo`}>{t("reportMemoLabel")}</label>
              <textarea
                id={`${id}-memo`}
                name="memo"
                value={memo}
                aria-invalid={errors.memo !== undefined}
                aria-describedby={
                  errors.memo === undefined ? memoHelpId : `${memoHelpId} ${memoErrorId}`
                }
                onChange={(event) => {
                  setMemo(event.target.value);
                }}
              />
            </p>
            <p id={memoHelpId}>{t("fieldMaxHelp", { max: REPORT_MEMO_RULE.max })}</p>
            {errors.memo !== undefined && (
              <p id={memoErrorId} role="alert">
                {t(memoErrorKeys[errors.memo], { max: REPORT_MEMO_RULE.max })}
              </p>
            )}
            <button
              type="submit"
              disabled={pending}
              aria-describedby={submitError ? submitErrorId : undefined}
            >
              {t("reportSubmit")}
            </button>{" "}
            <button type="button" disabled={pending} onClick={close}>
              {t("cancel")}
            </button>
            {submitError && (
              <p id={submitErrorId} role="alert">
                {t(submitError)}
              </p>
            )}
          </form>
        </div>
      )}
      {opened && <p role="status">{done && <span>{t("reportDone")}</span>}</p>}
    </div>
  );
}
