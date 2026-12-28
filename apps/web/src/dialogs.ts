// 確認の表示（詳細設計 features.md §2.1 #32・§3.4）。jsdom の window.confirm は動かないので、
// 画面の UT ではこのファイルを偽物にする（src/navigation.ts と同じ考え方）
export function confirmAction(message: string): boolean {
  return window.confirm(message);
}
