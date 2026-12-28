import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import type { MeResponse } from "../../shared/api";
import { ApiError, fetchMe } from "../api";

// ログインの状態（詳細設計 auth.md §2.1 #23）。
// unknown: まだ /api/me を読んでいない（初めの状態）、loading: 読み込み中、signedOut: ログインなし（401）、
// onboarding: 同意前、member: メンバー、unavailable: 接続できない（通信の失敗・5xx など）
export type AuthState =
  | { status: "unknown" }
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "onboarding"; me: MeResponse }
  | { status: "member"; me: MeResponse }
  | { status: "unavailable" };

export interface AuthContextValue {
  state: AuthState;
  // /api/me を読み直す。結果は state に入れ、例外は投げない
  refresh: () => Promise<void>;
  // ログインの状態と、持っているデータを消す（ログアウト・後からの 401）
  clear: () => void;
  // 画面の API が後から返したエラーを扱う。401 → /login、onboarding_required → /welcome。ほかは投げ直す
  handleApiError: (error: unknown) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function stateFromMe(me: MeResponse): AuthState {
  return me.onboarded ? { status: "member", me } : { status: "onboarding", me };
}

// 全体を包むが、自分からは /api/me を読まない（門番のない SCR-02 で API を呼ばないため。§4.6）。
// 読むのは RequireAuth・SCR-01 が refresh() を呼んだときだけ
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [state, setState] = useState<AuthState>({ status: "unknown" });
  // 最後に始めた読み込みの番号。古い読み込みの結果や、clear() の前に始めた読み込みの結果は捨てる
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    generation.current += 1;
    const current = generation.current;
    setState({ status: "loading" });
    let next: AuthState;
    try {
      next = stateFromMe(await fetchMe());
    } catch (error) {
      next =
        error instanceof ApiError && error.status === 401
          ? { status: "signedOut" }
          : { status: "unavailable" };
    }
    if (current === generation.current) {
      setState(next);
    }
  }, []);

  const clear = useCallback(() => {
    generation.current += 1;
    setState({ status: "signedOut" });
  }, []);

  const handleApiError = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 401) {
        clear();
        void navigate("/login", { replace: true });
        return;
      }
      if (error instanceof ApiError && error.code === "onboarding_required") {
        void navigate("/welcome", { replace: true });
        return;
      }
      throw error;
    },
    [clear, navigate],
  );

  const value = useMemo(
    () => ({ state, refresh, clear, handleApiError }),
    [state, refresh, clear, handleApiError],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

// 部品とフックを同じファイルに置く（詳細設計 auth.md §2.1 #23 のファイルの分け方）。開発中の画面の差し替えは、
// このファイルを変えたときだけ全体の読み込み直しになる
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return value;
}
