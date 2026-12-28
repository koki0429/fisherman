import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, signOut } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t } from "../i18n";

// SCR-15 共通のヘッダー（詳細設計 auth.md §2.1 #29・§3.5、features.md §2.1 #39・§4.7.2）。
// アプリ名、メニュー（同意済みのメンバーだけ。同意前はどの画面も /welcome に移るので出さない）、ログアウト。
// 運営者（/api/me の isAdmin）には「通報の一覧」も出す
export function Header() {
  const { state, clear } = useAuth();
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
      {state.status === "member" && (
        <nav aria-label={t("navLabel")}>
          <ul>
            <li>
              <Link to="/">{t("navTimeline")}</Link>
            </li>
            <li>
              <Link to="/map">{t("navMap")}</Link>
            </li>
            <li>
              <Link to="/catches/new">{t("navPostCatch")}</Link>
            </li>
            {state.me.isAdmin && (
              <li>
                <Link to="/admin/reports">{t("navAdminReports")}</Link>
              </li>
            )}
          </ul>
        </nav>
      )}
      <button type="button" disabled={pending} onClick={logout}>
        {t("logout")}
      </button>
      {failed && <p role="alert">{t("logoutFailed")}</p>}
    </header>
  );
}
