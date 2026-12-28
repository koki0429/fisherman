// ページングの「続きの印」（詳細設計 features.md §2.1 #7・§4.1）。
// 形は "<時刻の数値>_<id>"（釣果・通報は created_at、変更履歴は changed_at）。画面は中身を読まずにそのまま返す。

export interface Cursor {
  // UNIX 時刻のミリ秒
  at: number;
  id: string;
}

const CURSOR_PATTERN =
  /^(\d{1,15})_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/u;

export function encodeCursor(at: number, id: string): string {
  return `${at}_${id}`;
}

// 形が違えば null（ルートは 400 invalid_input にする）
export function decodeCursor(value: string): Cursor | null {
  if (!CURSOR_PATTERN.test(value)) {
    return null;
  }
  const separator = value.indexOf("_");
  return { at: Number(value.slice(0, separator)), id: value.slice(separator + 1) };
}
