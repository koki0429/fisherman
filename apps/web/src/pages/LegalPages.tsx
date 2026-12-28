import { Link } from "react-router";
import { t, type MessageKey } from "../i18n";
import { privacyContent, termsContent, type LegalDocument } from "../i18n/legal";

// SCR-12 利用規約・SCR-13 プライバシーポリシー（詳細設計 features.md §2.1 #58・§4.7.2・§4.9。FR-042）。
// 公開のページ（門番の外）で、API を呼ばない。本文は src/i18n/legal.ts
function LegalPage({ titleKey, content }: { titleKey: MessageKey; content: LegalDocument }) {
  return (
    <main>
      <h1>{t(titleKey)}</h1>
      <p>{`${t("legalEnactedOn")}: ${content.enactedOn}`}</p>
      {content.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
      <p>
        <Link to="/login">{t("backToLogin")}</Link>
      </p>
    </main>
  );
}

export function TermsPage() {
  return <LegalPage titleKey="termsTitle" content={termsContent} />;
}

export function PrivacyPage() {
  return <LegalPage titleKey="privacyTitle" content={privacyContent} />;
}
