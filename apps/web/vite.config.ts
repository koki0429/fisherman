import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// maplibre-gl のライセンスの文（BSD-3-Clause。詳細設計 features.md §10.2 P-F16）。
// 配布物に著作権の表示とライセンスの文を付ける条件があるので、画面の配布物（dist/client）に
// licenses/maplibre-gl.txt として写す。地図の画面のリンク（src/map/config.ts の MAP_LICENSE_PATH）から開ける
const MAPLIBRE_LICENSE_FILE = fileURLToPath(
  new URL("./node_modules/maplibre-gl/LICENSE.txt", import.meta.url),
);

function maplibreLicense(): Plugin {
  return {
    name: "fisherman:maplibre-license",
    // 画面（client）の配布物だけに出す（Worker には地図の部品が入らない）
    applyToEnvironment: (environment) => environment.name === "client",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "licenses/maplibre-gl.txt",
        source: readFileSync(MAPLIBRE_LICENSE_FILE, "utf8"),
      });
    },
  };
}

// SPA（src/）と Worker（worker/）を 1 つの Cloudflare Worker としてビルド・配信する
export default defineConfig({
  plugins: [react(), cloudflare(), maplibreLicense()],
  build: {
    rolldownOptions: {
      // 最小化しても、ライセンスの注記のコメント（@license・/*! など）を残す（P-F16。Vite は最小化のとき既定で消す）
      output: { comments: { legal: true } },
    },
  },
});
