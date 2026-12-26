# syntax=docker/dockerfile:1
# ローカル開発・テスト専用のイメージ（本番では使わない。本番は Cloudflare Workers）
# workerd（Wrangler / Vite プラグインが使う Workers ランタイム）は glibc 2.35 以上が必要なため、
# Alpine ではなく Debian（bookworm）を使う。workerd がシステムの CA 証明書を必要とするため、
# ca-certificates を含む通常版（slim ではない）を使う。
FROM node:22-bookworm

ENV WRANGLER_SEND_METRICS=false \
    WRANGLER_HIDE_BANNER=true

# TLS を中継するプロキシの内側でビルドする場合だけ、その CA 証明書を BuildKit の secret で渡せる（任意）。
#   docker build --secret id=extra_ca,src=<CA 証明書のパス> -t fisherman-web:dev .
# 証明書はイメージに残らない。
RUN --mount=type=secret,id=extra_ca \
  if [ -f /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
  npm install -g pnpm@10.28.0

WORKDIR /app

# 依存パッケージだけ先に入れて、ソース変更時のキャッシュを効かせる
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN --mount=type=secret,id=extra_ca \
  if [ -f /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi; \
  pnpm install --frozen-lockfile

COPY . .

EXPOSE 5173

# ローカル D1 にマイグレーションを適用してから、開発サーバーを 0.0.0.0 で起動する
CMD ["sh", "-c", "pnpm db:migrate:local && pnpm --filter @fisherman/web exec vite dev --host 0.0.0.0 --port 5173 --strictPort"]
