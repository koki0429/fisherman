import { useEffect, useId, useRef, useState } from "react";
import { Link, Navigate } from "react-router";
import { startGoogleSignIn } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t } from "../i18n";

// SCR-01 ログイン（詳細設計 auth.md §4.6）。データは 1 件も出さない
export function LoginPage() {
  const { state, refresh } = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const errorId = `${useId()}-error`;

  useEffect(() => {
    // 既にログインしていれば / に移す
    void refresh();
  }, [refresh]);

  useEffect(() => {
    // Google の画面からブラウザの戻るボタンで戻ると、押したあとの状態のまま bfcache から復元される。
    // そのときはボタンを押せる状態に戻す（詳細設計 auth.md §4.6）
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPending(false);
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  useEffect(() => {
    // 失敗のあとは、押せる状態に戻ったボタンにフォーカスを戻す（押している間は押せなくしたため）
    if (failed) {
      buttonRef.current?.focus();
    }
  }, [failed]);

  if (state.status === "member" || state.status === "onboarding") {
    return <Navigate to="/" replace />;
  }

  const signIn = () => {
    setPending(true);
    setFailed(false);
    // 成功したら Google のログイン画面に移るので、ボタンは押せないままにする
    startGoogleSignIn().catch(() => {
      setFailed(true);
      setPending(false);
    });
  };

  return (
    <main>
      <h1>{t("appTitle")}</h1>
      <h2>{t("loginTitle")}</h2>
      {/* 失敗したときだけ、文言をボタンの説明にする */}
      <button
        ref={buttonRef}
        type="button"
        disabled={pending}
        aria-describedby={failed ? errorId : undefined}
        onClick={signIn}
      >
        {t("loginWithGoogle")}
      </button>
      {failed && (
        <p id={errorId} role="alert">
          {t("loginStartFailed")}
        </p>
      )}
      <p>
        <Link to="/terms">{t("termsLink")}</Link> <Link to="/privacy">{t("privacyLink")}</Link>
      </p>
    </main>
  );
}
