import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// SPA（src/）と Worker（worker/）を 1 つの Cloudflare Worker としてビルド・配信する
export default defineConfig({
  plugins: [react(), cloudflare()],
});
