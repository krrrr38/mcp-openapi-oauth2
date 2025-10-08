# MCP OpenAPI OAuth2 Server

OpenAPI spec から MCP リソースを自動生成するサーバー。

## セットアップ

```bash
pnpm install
pnpm run generate  # OpenAPI からリソース生成
pnpm run dev       # サーバー起動 (http://localhost:3030)
```

## Claude Desktop 設定

`~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "petstore": {
      "url": "http://localhost:3030/mcp"
    }
  }
}
```

サーバーを `pnpm run dev` で起動してから Claude Desktop を再起動してください。

## コマンド

- `pnpm run generate` - OpenAPI から8つのリソースを生成
- `pnpm run dev` - 開発サーバー起動
- `pnpm run build` - ビルド
- `pnpm run lint` - リント
- `pnpm run format` - フォーマット

## エンドポイント

- `GET /health` - ヘルスチェック
- `GET/POST /mcp` - MCP StreamableHTTP エンドポイント (Claude Desktop用)

## アーキテクチャ

```
src/
├── index.ts               # サーバー (Hono + StreamableHTTP)
├── generator/             # OpenAPI → リソース生成
└── resources/
    ├── types.ts          # 型定義
    └── index.ts          # 生成されたリソース
```
