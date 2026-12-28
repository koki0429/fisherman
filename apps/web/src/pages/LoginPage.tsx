import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { startGoogleSignIn } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t } from "../i18n";

// SCR-01 ログイン（詳細設計 auth.md §4.6）。データは 1 件も出さない
export function LoginPage() {
  const { state, refresh } = useAuth();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // 既にログインしていれば / に移す
    void refresh();
  }, [refresh]);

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
      <button type="button" disabled={pending} onClick={signIn}>
        {t("loginWithGoogle")}
      </button>
      {failed && <p role="alert">{t("loginStartFailed")}</p>}
      <p>
        <Link to="/terms">{t("termsLink")}</Link> <Link to="/privacy">{t("privacyLink")}</Link>
      </p>
    </main>
  );
}
