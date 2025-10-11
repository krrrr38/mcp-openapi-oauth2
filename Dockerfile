# シンプルで軽量なNode.js Alpine イメージを使用
FROM node:20-alpine AS builder

# pnpmをインストール
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# 依存関係のインストール（キャッシュ効率化）
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# ソースコードをコピー
COPY src ./src
COPY tsconfig.json biome.json ./

# specs/ ディレクトリをビルド時にコピー（COPY --from=context でビルドコンテキストから取得）
COPY specs ./specs

# OpenAPIツール生成とビルド
RUN pnpm run build

# 本番用の軽量イメージ
FROM node:20-alpine

# pnpmをインストール
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# 本番依存関係のみインストール
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

# ビルド成果物をコピー
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/__generated__ ./src/__generated__

# ヘルスチェック
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3030/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

# 環境変数のデフォルト値
ENV PORT=3030 \
    NODE_ENV=production

# ポート公開
EXPOSE 3030

# サーバ起動
CMD ["node", "dist/index.js"]
