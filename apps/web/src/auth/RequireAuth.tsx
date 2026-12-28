import { useEffect, useId, useState } from "react";
import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { t } from "../i18n";
import { useAuth } from "./AuthProvider";

// 画面の門番（詳細設計 auth.md §2.1 #24・§4.6）。共通の枠が表示されるたびに /api/me を 1 回読み
// （子のルートの切り替えでは読み直さない）、読み終えるまでは「読み込み中」だけを出す
// （前の画面の状態が残っていても、データや部品を出さない）。
// ログインなし → /login、接続できない → 再読み込みのボタン。同意前・メンバーなら中身を出す
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state, refresh } = useAuth();
  const [checked, setChecked] = useState(false);
  // 再読み込みを押したあとかどうか。押したあとにまた接続できなかったら、ボタンにフォーカスを戻す
  const [retried, setRetried] = useState(false);
  const errorId = `${useId()}-error`;

  useEffect(() => {
    // アンマウント後に終わっても、React は状態の更新を無視するだけなので後始末は不要
    void refresh().then(() => {
      setChecked(true);
    });
  }, [refresh]);

  if (!checked || state.status === "unknown" || state.status === "loading") {
    return (
      <main>
        <h1>{t("appTitle")}</h1>
        <p role="status">{t("loading")}</p>
      </main>
    );
  }
  if (state.status === "signedOut") {
    return <Navigate to="/login" replace />;
  }
  if (state.status === "unavailable") {
    return (
      <main>
        <h1>{t("appTitle")}</h1>
        <p id={errorId} role="alert">
          {t("connectionError")}
        </p>
        {/* 読み込み中はボタンが消えるので、出し直したときに autoFocus でフォーカスを戻す（最初の表示では奪わない）。
            ボタンは接続できなかったときだけ出るので、文言をいつもボタンの説明にする */}
        <button
          type="button"
          autoFocus={retried}
          aria-describedby={errorId}
          onClick={() => {
            setRetried(true);
            void refresh();
          }}
        >
          {t("retry")}
        </button>
      </main>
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

// 運営者だけの画面の門番（詳細設計 features.md §2.1 #56・§4.7.1。SCR-14）。RequireOnboarding の内側で使う。
// 運営者でなければ、知らないパスと同じ文言 notFound だけを出す（運営者の画面があることを知らせない。中身も
// 描かないので、画面の API も呼ばない。§2.3 の /api/admin/* の扱いと同じ考え方）
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { state } = useAuth();
  if (state.status === "member" && state.me.isAdmin) {
    return children;
  }
  return <h1>{t("notFound")}</h1>;
}
