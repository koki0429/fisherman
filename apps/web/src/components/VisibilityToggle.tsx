import { useId, useState } from "react";
import type { ReportTargetType } from "../../shared/domain";
import { ApiError, setCatchVisibility, setSpotVisibility } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey } from "../i18n";

interface VisibilityToggleProps {
  // 釣果（API-062）か釣り場（API-063）か
  targetType: ReportTargetType;
  targetId: string;
  // 対象そのものが今、非表示か（釣果なら釣果そのものの hidden。釣り場の非表示は含めない。§4.6.1）
  hidden: boolean;
  // 切り替えが済んだとき（200）。新しい状態を渡す
  onChange: (hidden: boolean) => void;
}

// 運営者の「非表示にする／表示に戻す」（詳細設計 features.md §2.1 #54・§3.5・§4.7.2。FR-032）。
// 運営者（/api/me の isAdmin）だけに出し、ほかの人には何も出さない。元に戻せる操作なので確認なしで切り替える。
// 送っている間は押せない。失敗したら状態は元のまま、文言を出す
export function VisibilityToggle({
  targetType,
  targetId,
  hidden,
  onChange,
}: VisibilityToggleProps) {
  const { state, handleApiError } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const errorId = `${useId()}-error`;

  if (state.status !== "member" || !state.me.isAdmin) {
    return null;
  }

  const toggle = () => {
    const next = !hidden;
    setPending(true);
    setError(null);
    const request =
      targetType === "catch"
        ? setCatchVisibility(targetId, next)
        : setSpotVisibility(targetId, next);
    request.then(
      () => {
        setPending(false);
        onChange(next);
      },
      (reason: unknown) => {
        setPending(false);
        if (reason instanceof ApiError && reason.status === 404) {
          setError("errorNotFound");
          return;
        }
        if (reason instanceof ApiError && reason.status === 403) {
          // 運営者から外された（ADMIN_EMAILS から消した）など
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
    <>
      <button
        type="button"
        disabled={pending}
        aria-describedby={error ? errorId : undefined}
        onClick={toggle}
      >
        {t(hidden ? "adminUnhide" : "adminHide")}
      </button>
      {error && (
        <p id={errorId} role="alert">
          {t(error)}
        </p>
      )}
    </>
  );
}
