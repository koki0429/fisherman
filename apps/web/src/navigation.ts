// ほかのサイト（Google のログイン画面）に移る。
// jsdom の window.location.assign は置き換えられない（設定を変えられない項目）ため、UT で偽物に替えられるように
// この関数に分ける（詳細設計 auth.md §7 の「window.location.assign は置き換える」の書き方）
export function assignLocation(url: string): void {
  window.location.assign(url);
}
