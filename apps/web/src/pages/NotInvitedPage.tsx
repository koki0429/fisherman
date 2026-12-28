import { Link } from "react-router";
import { t } from "../i18n";

// SCR-02 招待されていません（詳細設計 auth.md §4.6）。API を呼ばない。
// URL の error の値は表示しない（Better Auth の内部の理由を見せない。許可していない理由も区別しない）
export function NotInvitedPage() {
  return (
    <main>
      <h1>{t("appTitle")}</h1>
      <h2>{t("notInvitedTitle")}</h2>
      <p>{t("notInvitedBody")}</p>
      <p>
        <Link to="/login">{t("backToLogin")}</Link>
      </p>
    </main>
  );
}
