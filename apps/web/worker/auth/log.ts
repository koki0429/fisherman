// Better Auth のログを、メールアドレスを出さずに出す（詳細設計 auth.md §2.1 #6・B-19・§7。HNS-043 (6)）。

const MAX_LOG_LENGTH = 200;

// 空白で区切る（区切りの空白も残すため、捕まえる組にする）。
const WHITESPACE = /(\s+)/u;

// 空白で区切った各区切りのうち、「@」か URL に符号化された「%40」を含むものを、
// 丸ごとメールアドレスとみなす（取りこぼすより、余分に消す側に倒す）。「%40」は数字だけなので、大文字・小文字の違いはない。
// 正規表現での置き換えは、空白も @ もない長い文で処理時間が長さの 2 乗に増えるため使わない（線形の処理にする）。
function looksLikeEmail(part: string): boolean {
  return part.includes("@") || part.includes("%40");
}

// メールアドレスの形の文字を <email> に置き換え、200 文字で切る。
// 置き換えてから切る（先に切ると、アドレスの一部が残るおそれがあるため）。
// 文字数は Unicode の符号位置で数える（サロゲートペアの途中で切らない）。
export function sanitizeLogMessage(message: string): string {
  const replaced = message
    .split(WHITESPACE)
    .map((part) => (looksLikeEmail(part) ? "<email>" : part))
    .join("");
  return Array.from(replaced).slice(0, MAX_LOG_LENGTH).join("");
}

// Better Auth の logger の設定（B-19）。level が error のときだけ、置き換えた文 1 つを console.error に出す。
// 追加の引数（メールアドレスを含むオブジェクトなどが渡されうる）は出さない。
export interface AuthLogger {
  level: "error";
  log: (level: string, message: string, ...args: unknown[]) => void;
}

export const authLogger: AuthLogger = {
  level: "error",
  log(level, message) {
    if (level === "error") {
      console.error(sanitizeLogMessage(message));
    }
  },
};
