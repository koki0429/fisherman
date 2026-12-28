import { useState } from "react";
import { useNavigate } from "react-router";
import { ApiError, signOut } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t } from "../i18n";

// SCR-15 共通のヘッダー（詳細設計 auth.md §2.1 #29・§3.5）。この範囲ではアプリ名とログアウトだけ
export function Header() {
  const { clear } = useAuth();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const logout = () => {
    setPending(true);
    setFailed(false);
    signOut()
      .catch((error: unknown) => {
        // 4xx はサーバーにもうセッションがない（期限切れなど）ので、成功として扱う（§3.5 の 3）
        if (!(error instanceof ApiError && error.status < 500)) {
          throw error;
        }
      })
      .then(
        () => {
          // 画面の中のログインの状態と、持っているデータを消してから SCR-01 に移る
          clear();
          void navigate("/login", { replace: true });
        },
        () => {
          // 通信の失敗・5xx: セッションが残っているかもしれないので、移らない（§3.5 の 4）
          setFailed(true);
          setPending(false);
        },
      );
  };

  return (
    <header>
      <span>{t("appTitle")}</span>{" "}
      <button type="button" disabled={pending} onClick={logout}>
        {t("logout")}
      </button>
      {failed && <p role="alert">{t("logoutFailed")}</p>}
    </header>
  );
}
