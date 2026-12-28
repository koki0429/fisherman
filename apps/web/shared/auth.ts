// ログインの戻り先の決まった値（詳細設計 auth.md §2.1 #21）。画面と Worker で同じものを使う。

// ログインが成功したあとに移る、自分のサイトの中のパス
export const AUTH_CALLBACK_PATH = "/";

// ログインが失敗したとき（許可していないアドレスなど）に移る、自分のサイトの中のパス（SCR-02）
export const AUTH_ERROR_PATH = "/not-invited";

// API-001 の応答の url の送り先として認める origin（画面が確かめる。§4.6 SCR-01）
export const GOOGLE_AUTH_ORIGIN = "https://accounts.google.com";
