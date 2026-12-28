// 地図の決まった値（詳細設計 features.md §2.1 #41。ADR-0004）。
// スタイルとタイルはブラウザが OpenFreeMap から直接読む（Worker を通さない）。読むホストは public/_headers の CSP に入れる

// OpenFreeMap のスタイル（要確認 C-F02。ステージングのブラウザの通信の記録で、読むホストが tiles.openfreemap.org だけか確かめる）
export const MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

// 最初の中心とズーム（セブ島の全体が見える案。要確認 C-F10。変えるときは値だけを直す）。
// MapLibre の順番に合わせ、中心は [経度, 緯度]
export const MAP_INITIAL_VIEW = {
  center: [123.75, 10.35],
  zoom: 8,
} as const satisfies { center: readonly [number, number]; zoom: number };
