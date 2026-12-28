import { t } from "../i18n";

// SCR-12 利用規約・SCR-13 プライバシーポリシーの仮のページ（詳細設計 auth.md §4.6）。公開のページで、API を呼ばない。
// 本物の文は FR-042 の PR で入れる（§9）
export function TermsPage() {
  return (
    <main>
      <h1>{t("termsTitle")}</h1>
      <p>{t("comingSoon")}</p>
    </main>
  );
}

export function PrivacyPage() {
  return (
    <main>
      <h1>{t("privacyTitle")}</h1>
      <p>{t("comingSoon")}</p>
    </main>
  );
}
