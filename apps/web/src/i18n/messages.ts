// 画面に表示する文言の辞書（FR-043）。画面は日本語だけ（Q-019）。
// 言語を足すときは、`Messages` 型の辞書をここに足し、index.ts の locales と dictionaries に登録する（型で漏れを検出する）。
export const ja = {
  appTitle: "fisherman",
  tagline: "近くの釣りスポットと釣果を、タイムラインと地図で。",
  healthLabel: "API の状態",
  healthLoading: "確認中…",
  healthOk: "正常",
  healthError: "利用できません",
  // ログイン・ログアウト（詳細設計 auth.md §4.7）
  loginTitle: "ログイン",
  loginWithGoogle: "Google でログイン",
  loginStartFailed: "ログインを始められませんでした。もう一度お試しください。",
  termsLink: "利用規約",
  privacyLink: "プライバシーポリシー",
  notInvitedTitle: "招待されていません",
  notInvitedBody:
    "招待されたメールアドレスの Google アカウントでログインしてください。うまくいかないときは、時間をおいてもう一度お試しください。",
  backToLogin: "ログイン画面に戻る",
  // SCR-03 はじめての設定（詳細設計 auth.md §4.6・§4.7）
  welcomeTitle: "はじめての設定",
  welcomeLead:
    "はじめに、利用規約とプライバシーポリシーをお読みのうえ同意し、投稿に表示する名前を決めてください。",
  agreeTerms: "利用規約とプライバシーポリシーに同意します",
  displayNameLabel: "表示名",
  displayNameHelp: "1〜20 文字。投稿に表示されます。Google の名前は使いません",
  displayNameRequired: "表示名を入力してください。",
  displayNameInvalidChar: "改行や、文字の向きを変える記号などは使えません",
  displayNameTooLong: "表示名は 20 文字までです。",
  displayNameTooManyBytes: "表示名が長すぎます。絵文字などは 1 文字でも長く数えることがあります。",
  welcomeSubmit: "はじめる",
  errorInvalidInput: "入力の内容を確かめて、もう一度お試しください。",
  errorUnknown: "うまくいきませんでした。時間をおいてもう一度お試しください。",
  logout: "ログアウト",
  logoutFailed: "ログアウトできませんでした。もう一度お試しください。",
  loading: "読み込み中…",
  connectionError: "接続できません。もう一度お試しください。",
  retry: "再読み込み",
  notFound: "ページが見つかりません",
  // 利用規約・プライバシーポリシーの仮のページ（SCR-12・13。本物の文は FR-042 の PR で入れる。auth.md §4.6）
  termsTitle: "利用規約",
  privacyTitle: "プライバシーポリシー",
  comingSoon: "準備中です。",
} as const;

export type MessageKey = keyof typeof ja;
export type Messages = Record<MessageKey, string>;
