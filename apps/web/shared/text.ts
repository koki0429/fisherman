// 文字の数え方（詳細設計 auth.md §2.1 #19・§4.3）。画面とサーバーで同じものを使う。

// 見た目の 1 文字（書記素）で区切る。絵文字の家族（ZWJ でつないだもの）や結合文字つきの文字も 1 文字と数える。
const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const utf8Encoder = new TextEncoder();

// 見た目の文字数（書記素の数）
export function countGraphemes(text: string): number {
  return Array.from(graphemeSegmenter.segment(text)).length;
}

// UTF-8 でのバイト数
export function utf8ByteLength(text: string): number {
  return utf8Encoder.encode(text).length;
}

// 改行の正規化（詳細設計 features.md §2.1 #10・§4.2.1 の 2）。\r\n と \r を \n にする（複数行の項目だけで使う）
export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/gu, "\n");
}
