import { useEffect, useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { type DisplayNameError, validateDisplayName } from "../../shared/validation/display-name";
import { ApiError, submitOnboarding } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey } from "../i18n";

// 表示名の規則の理由ごとの文言（詳細設計 auth.md §4.6・§4.7）
const displayNameMessages: Record<DisplayNameError, MessageKey> = {
  required: "displayNameRequired",
  invalid_char: "displayNameInvalidChar",
  too_long: "displayNameTooLong",
  too_many_bytes: "displayNameTooManyBytes",
};

// SCR-03 はじめての設定（詳細設計 auth.md §3.4・§4.6）。RequireAuth の内側に置く（ログインなし → /login）。
// 利用規約・プライバシーポリシーへの同意と表示名を API-011 に送る
export function WelcomePage() {
  const { state, refresh, handleApiError } = useAuth();
  const navigate = useNavigate();
  const [agreed, setAgreed] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [pending, setPending] = useState(false);
  // 入力欄の下に出す、表示名の規則の文言
  const [fieldError, setFieldError] = useState<MessageKey | null>(null);
  // 送ったあとに出す文言（サーバーの 400・そのほかの失敗）
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const id = useId();
  const inputId = `${id}-display-name`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const submitErrorId = `${id}-submit-error`;
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // 送ったあとの失敗（400・500・通信の失敗など）では、押せる状態に戻ったボタンにフォーカスを戻す
    // （送っている間は押せなくしたため。§4.6）
    if (submitError) {
      buttonRef.current?.focus();
    }
  }, [submitError]);

  if (state.status === "member") {
    // 同意済みなら / に移す
    return <Navigate to="/" replace />;
  }

  // 同意を記録したあと（409 の二重送信も含む）は、/api/me を読み直してから / に移る
  const finish = async () => {
    await refresh();
    void navigate("/", { replace: true });
  };

  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 409) {
      return finish();
    }
    if (error instanceof ApiError && error.status === 400) {
      setSubmitError("errorInvalidInput");
    } else {
      try {
        // 401 → /login、onboarding_required → /welcome。ほかは投げ直されるので、ここで文言を出す
        handleApiError(error);
      } catch {
        setSubmitError("errorUnknown");
      }
    }
    setPending(false);
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    const result = validateDisplayName(displayName);
    if (!result.ok) {
      // 送らない
      setFieldError(displayNameMessages[result.reason]);
      return;
    }
    setFieldError(null);
    setPending(true);
    void submitOnboarding({ acceptTerms: true, displayName: result.value }).then(finish, fail);
  };

  return (
    <>
      <h1>{t("welcomeTitle")}</h1>
      <p>{t("welcomeLead")}</p>
      {/* 新しいタブで開く（入力中の表示名を失わないように。§4.6） */}
      <p>
        <a href="/terms" target="_blank" rel="noopener noreferrer">
          {t("termsLink")}
        </a>{" "}
        <a href="/privacy" target="_blank" rel="noopener noreferrer">
          {t("privacyLink")}
        </a>
      </p>
      <form onSubmit={submit} noValidate>
        <p>
          <label>
            <input
              type="checkbox"
              checked={agreed}
              onChange={(event) => {
                setAgreed(event.target.checked);
              }}
            />
            {t("agreeTerms")}
          </label>
        </p>
        <p>
          <label htmlFor={inputId}>{t("displayNameLabel")}</label>
          {/* maxLength は使わない（ブラウザは UTF-16 の単位で数え、規則と食い違うため。§4.6） */}
          <input
            id={inputId}
            type="text"
            value={displayName}
            aria-invalid={fieldError !== null}
            aria-describedby={fieldError ? `${helpId} ${errorId}` : helpId}
            onChange={(event) => {
              setDisplayName(event.target.value);
            }}
          />
        </p>
        <p id={helpId}>{t("displayNameHelp")}</p>
        {fieldError && (
          <p id={errorId} role="alert">
            {t(fieldError)}
          </p>
        )}
        {/* 同意にチェックが入るまで押せない */}
        {/* 失敗したときだけ、文言をボタンの説明にする */}
        <button
          ref={buttonRef}
          type="submit"
          disabled={!agreed || pending}
          aria-describedby={submitError ? submitErrorId : undefined}
        >
          {t("welcomeSubmit")}
        </button>
        {submitError && (
          <p id={submitErrorId} role="alert">
            {t(submitError)}
          </p>
        )}
      </form>
    </>
  );
}
