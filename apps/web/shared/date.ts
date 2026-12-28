// 日付（詳細設計 features.md §2.1 #12・§4.1・§4.2.3）。画面とサーバーで同じものを使う。
// フィリピン（Asia/Manila）は UTC+8 で夏時間がないので、8 時間を足すだけでよい。

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;

// 確認日・釣った日の年の下限（Date.UTC が 0〜99 年を 1900 年代として扱うため。§10.2 P-F14）
const MIN_YEAR = 1900;

// フィリピン時間の今日（YYYY-MM-DD）。時刻は引数で受ける（UT で境目の日を作るため）
export function manilaToday(now: Date): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

// YYYY-MM-DD の形で、実在する日（2026-02-29・2026-13-01 は不可）で、年が 1900 以上か
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  const match = ISO_DATE.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < MIN_YEAR) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

// 日時（UNIX 時刻のミリ秒）をフィリピン時間の YYYY-MM-DD HH:mm で表す（基本設計 §3.3）
export function formatManilaDateTime(ms: number): string {
  const iso = new Date(ms + MANILA_OFFSET_MS).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}
