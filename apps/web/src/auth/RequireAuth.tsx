import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { t } from "../i18n";
import { useAuth } from "./AuthProvider";

// 画面の門番（詳細設計 auth.md §2.1 #24・§4.6）。表示されるたびに /api/me を 1 回読み、読み終えるまでは
// 「読み込み中」だけを出す（前の画面の状態が残っていても、データや部品を出さない）。
// ログインなし → /login、接続できない → 再読み込みのボタン。同意前・メンバーなら中身を出す
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state, refresh } = useAuth();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    // アンマウント後に終わっても、React は状態の更新を無視するだけなので後始末は不要
    void refresh().then(() => {
      setChecked(true);
    });
  }, [refresh]);

  if (!checked || state.status === "unknown" || state.status === "loading") {
    return <p role="status">{t("loading")}</p>;
  }
  if (state.status === "signedOut") {
    return <Navigate to="/login" replace />;
  }
  if (state.status === "unavailable") {
    return (
      <div>
        <p role="alert">{t("connectionError")}</p>
        <button
          type="button"
          onClick={() => {
            void refresh();
          }}
        >
          {t("retry")}
        </button>
      </div>
    );
  }
  return children;
}

// 同意前なら /welcome に移す（SCR-03）。RequireAuth の内側で使う（state は同意前かメンバーのどちらか）
export function RequireOnboarding({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status === "onboarding") {
    return <Navigate to="/welcome" replace />;
  }
  return children;
}
