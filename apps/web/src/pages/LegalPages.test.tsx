import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { privacyContent, termsContent, type LegalDocument } from "../i18n/legal";
import { PrivacyPage, TermsPage } from "./LegalPages";

// UT-FT-150（SCR-12・13）。詳細設計 features.md §2.1 #57・#58・§4.7.2・§4.9・§6.2。FR-042・NFR-005

// メールアドレスの形の文字（リポジトリは公開なので、文に書かない。HNS-043 (5)）
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/u;

let fetchFn: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  // 公開のページは API を呼ばない。呼んだら失敗にする
  fetchFn = vi.fn<typeof fetch>(() => Promise.reject(new Error("unexpected request")));
  vi.stubGlobal("fetch", fetchFn);
});

function renderAt(path: "/terms" | "/privacy") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

function allText(content: LegalDocument): string[] {
  return content.sections.flatMap((section) => [section.heading, ...section.paragraphs]);
}

describe.each([
  ["/terms", "利用規約", termsContent, 11],
  ["/privacy", "プライバシーポリシー", privacyContent, 10],
] as const)("UT-FT-150: %s", (path, title, content, sectionCount) => {
  it("見出し・制定日・すべての節の見出しと段落を、順番どおりに出す", () => {
    renderAt(path);

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText("制定日: 2026-12-31")).toBeInTheDocument();
    expect(content.sections).toHaveLength(sectionCount);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(content.sections.map((section) => section.heading));
    expect(headings[0]).toMatch(/^1\. /u);
    expect(headings[sectionCount - 1]).toMatch(new RegExp(`^${String(sectionCount)}\\. `, "u"));
    for (const section of content.sections) {
      for (const paragraph of section.paragraphs) {
        // 段落が、その節の見出しと同じ <section> の中にある
        const box = screen.getByText(paragraph).closest("section");
        expect(box?.querySelector("h2")?.textContent).toBe(section.heading);
      }
    }
  });

  it("文にメールアドレスの形の文字がない（画面と本文の両方）", () => {
    renderAt(path);

    expect(document.body.textContent).not.toMatch(EMAIL_LIKE);
    for (const text of allText(content)) {
      expect(text).not.toMatch(EMAIL_LIKE);
    }
  });

  it("節の見出しと、節の中の段落が重ならない（React の key に使うため）", () => {
    const headings = content.sections.map((section) => section.heading);
    expect(new Set(headings).size).toBe(headings.length);
    for (const section of content.sections) {
      expect(section.paragraphs.length).toBeGreaterThan(0);
      expect(new Set(section.paragraphs).size).toBe(section.paragraphs.length);
    }
  });

  it("API を呼ばず、ログイン画面に戻るリンクで /login に移る", async () => {
    const user = userEvent.setup();
    renderAt(path);

    const link = screen.getByRole("link", { name: "ログイン画面に戻る" });
    expect(link).toHaveAttribute("href", "/login");
    await user.click(link);

    expect(screen.getByText("login page")).toBeInTheDocument();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe("UT-FT-150: 利用規約の節（J-2 の ⑤〜⑦・②）", () => {
  it("見える範囲・利用の許可・安全・裁判所の節がある", () => {
    renderAt("/terms");

    for (const name of [
      "4. 投稿が見える範囲",
      "5. 投稿の権利と利用の許可",
      "7. 釣りに行くときの安全",
      "11. 準拠法と裁判所",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
    expect(
      screen.getByText(/通報の内容と、通報したメンバーの表示名は、運営者だけが見られます。/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/投稿の著作権は、投稿したメンバーに残ります。/u)).toBeInTheDocument();
    expect(
      screen.getByText(/運営者の住所地を管轄する地方裁判所を、第一審の専属的な合意管轄裁判所/u),
    ).toBeInTheDocument();
  });
});

describe("UT-FT-150: プライバシーポリシーの NFR-005 の項目", () => {
  it("取得する情報・目的・委託先・OpenFreeMap への送信・削除の申し出の方法がある", () => {
    renderAt("/privacy");

    for (const name of [
      "1. 取得する情報",
      "2. 取得・保存しない情報",
      "3. 使う目的",
      "5. 外部の事業者",
      "7. 保存する期間と削除",
      "10. 問い合わせ",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
    // 委託先（Cloudflare・Google）と、地図の配信元 OpenFreeMap への送信
    expect(screen.getByText(/Cloudflare, Inc\.（米国。/u)).toBeInTheDocument();
    expect(screen.getByText(/Google LLC（米国。ログイン）/u)).toBeInTheDocument();
    expect(
      screen.getByText(/IP アドレスなどの通信の情報が OpenFreeMap に送られます。/u),
    ).toBeInTheDocument();
    // 現在地を取らない（NFR-005）
    expect(screen.getByText(/現在地/u)).toBeInTheDocument();
    // 削除の申し出の方法（メールアドレスは書かない）
    expect(
      screen.getByText(/招待を受けたときの連絡の方法で、運営者に申し出てください。/u),
    ).toBeInTheDocument();
  });

  it("利用規約に同意した日時（user.terms_accepted_at）を、1 の取得する情報・3 の目的・7 の削除するものに書く（J-2 の回答）", () => {
    renderAt("/privacy");

    const sectionText = (name: string) =>
      screen.getByRole("heading", { level: 2, name }).closest("section")?.textContent;
    expect(sectionText("1. 取得する情報")).toContain("表示名、利用規約に同意した日時、投稿の内容");
    expect(sectionText("3. 使う目的")).toContain("利用規約に同意したことの確認");
    expect(sectionText("7. 保存する期間と削除")).toContain(
      "表示名・利用規約に同意した日時・釣果の投稿・ログインの情報を削除します",
    );
  });

  it("退会後に名前なしで残るものと、Cloudflare の要求の記録（7 日間）がある", () => {
    renderAt("/privacy");

    expect(
      screen.getByText(
        /退会したあとも残りますが、表示名は消え、「退会したメンバー」と表示されます/u,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/要求の記録.*短い期間（7 日間）だけ残します。/u)).toBeInTheDocument();
  });
});
