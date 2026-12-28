import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

// 基本設計 §7.2 の lint の禁止（詳細設計 features.md §2.1 #31）: 利用者の入力を HTML として差し込む書き方
const noHtmlInjection = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message:
      "dangerouslySetInnerHTML は使えません（基本設計 §7.2）。文字は React の表示で出してください。",
  },
  {
    selector:
      "MemberExpression[property.name=/^(setHTML|innerHTML|outerHTML|insertAdjacentHTML)$/]",
    message:
      "HTML を差し込む書き方（setHTML・innerHTML・outerHTML・insertAdjacentHTML）は使えません（基本設計 §7.2）。",
  },
  {
    selector:
      "MemberExpression[computed=true][property.value=/^(setHTML|innerHTML|outerHTML|insertAdjacentHTML)$/]",
    message:
      "HTML を差し込む書き方（setHTML・innerHTML・outerHTML・insertAdjacentHTML）は使えません（基本設計 §7.2）。",
  },
  {
    // オブジェクトのプロパティとして渡す書き方: Object.assign(el, { innerHTML })、
    // JSX の展開 <div {...{ dangerouslySetInnerHTML }} />、createElement("div", { dangerouslySetInnerHTML }) など
    selector:
      "ObjectExpression > Property[key.name=/^(innerHTML|outerHTML|dangerouslySetInnerHTML)$/]",
    message:
      "HTML を差し込むプロパティ（innerHTML・outerHTML・dangerouslySetInnerHTML）は、オブジェクトで渡す書き方も使えません（基本設計 §7.2）。",
  },
  {
    // 文字や [] で書いたキー: { "innerHTML": x }、{ ["outerHTML"]: x }
    selector:
      "ObjectExpression > Property[key.value=/^(innerHTML|outerHTML|dangerouslySetInnerHTML)$/]",
    message:
      "HTML を差し込むプロパティ（innerHTML・outerHTML・dangerouslySetInnerHTML）は、オブジェクトで渡す書き方も使えません（基本設計 §7.2）。",
  },
  {
    // テンプレート文字列で書いたキー: { [`innerHTML`]: x }（文字の部分 quasis の 1 つ目を見る）
    selector:
      "ObjectExpression > Property[key.type='TemplateLiteral'][key.quasis.0.value.raw=/^(innerHTML|outerHTML|dangerouslySetInnerHTML)$/]",
    message:
      "HTML を差し込むプロパティ（innerHTML・outerHTML・dangerouslySetInnerHTML）は、オブジェクトで渡す書き方も使えません（基本設計 §7.2）。",
  },
];

// FR-043 の受入基準（画面の文言をコードに直接書かない）: 空白以外の文字を含む JSX の文字。文言は t(...) で出す。
// 属性に直接書いた文字（aria-label="…" など）は lint で見分けられないので、レビューで確かめる
const noJsxLiteralText = {
  selector: "JSXText[value=/\\S/]",
  message:
    "画面の文言は JSX に直接書かず、src/i18n/messages.ts に足して t(...) で出してください（FR-043）。",
};

export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/dist/",
    "**/coverage/",
    "**/.wrangler/",
    "**/playwright-report/",
    "**/test-results/",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
    },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}", "apps/web/shared/**/*.ts"],
    rules: { "no-restricted-syntax": ["error", ...noHtmlInjection] },
  },
  {
    // no-restricted-syntax は後の設定が前の設定を置き換えるので、HTML の禁止もここに並べる
    files: ["apps/web/src/**/*.tsx"],
    ignores: ["apps/web/src/**/*.test.tsx"],
    rules: { "no-restricted-syntax": ["error", ...noHtmlInjection, noJsxLiteralText] },
  },
  {
    files: ["**/*.config.{js,ts}", "apps/web/e2e/**/*.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["**/*.js"],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
]);
