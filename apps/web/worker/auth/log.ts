// Better Auth のログを、メールアドレスを出さずに出す（詳細設計 auth.md §2.1 #6・B-19・§7。HNS-043 (6)）。

const MAX_LOG_LENGTH = 200;

// 「@」を含む、空白のない並びを、まとめてメールアドレスとみなす（取りこぼすより、余分に消す側に倒す）。
const EMAIL_LIKE = /\S*@\S*/gu;

// メールアドレスの形の文字を <email> に置き換え、200 文字で切る。
// 置き換えてから切る（先に切ると、アドレスの一部が残るおそれがあるため）。
// 文字数は Unicode の符号位置で数える（サロゲートペアの途中で切らない）。
export function sanitizeLogMessage(message: string): string {
  const replaced = message.replace(EMAIL_LIKE, "<email>");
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
