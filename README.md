# MCP OpenAPI OAuth2 Server

OpenAPI spec から MCP ツールを自動生成するサーバー。

## セットアップ

```bash
pnpm install
pnpm run generate  # OpenAPI からツール生成
pnpm run dev       # サーバー起動 (http://localhost:3030)
```

## コマンド

### 開発

- `pnpm run generate` - OpenAPI から8つのツールを生成
  - `specs.config.json` からtoolsを生成
- `pnpm run dev` - 開発サーバー起動 (port 3030)
- `pnpm run build` - ビルド
- `pnpm run lint` - リント
- `pnpm run format` - フォーマット

### デバッグツール

- `pnpm run debug:mock-api` - Mock APIサーバー起動 (port 8080)
- `pnpm run debug:list-tools` - ツール一覧表示
- `pnpm run debug:call-tool` - ツール実行 (例: `pnpm run debug:call-tool getPetById '{"petId": "1"}'`)
- `pnpm run debug:inspector` - MCP Inspector起動 (ブラウザでテスト)

## エンドポイント

- `GET /health` - ヘルスチェック
- `GET/POST /mcp` - MCP StreamableHTTP エンドポイント (Claude Desktop用)

## Mock APIとの統合

ツールは環境変数`API_BASE_URL`で指定したAPIサーバーからデータを取得します。

```bash
# Mock APIサーバー起動 (port 8080)
pnpm run debug:mock-api

# MCPサーバー起動 (デフォルトでlocalhost:8080に接続)
pnpm run dev

# または別のAPIサーバーを指定
API_BASE_URL=https://api.example.com pnpm run dev
```

## アーキテクチャ

```
src/
├── index.ts               # サーバー (Hono + StreamableHTTP)
├── generator/             # OpenAPI → ツール生成
│   └── generate-from-openapi.ts  # ツール生成スクリプト
└── __generated__/         # 自動生成されたファイル
    ├── petstore/          # Petstore API tools
    ├── todo/              # Todo API tools
    ├── common/            # 共通コード (executor, security)
    └── index.ts           # aggregator

debug/
├── mock-api-server.ts    # Mock APIサーバー
├── list-tools.ts         # ツール一覧表示
└── call-tool.ts          # ツール実行
```

## 環境変数

- `PORT` - MCPサーバーのポート (デフォルト: 3030)
- `API_BASE_URL` - 接続先APIのベースURL (デフォルト: http://localhost:8080)
- `MOCK_API_PORT` - Mock APIサーバーのポート (デフォルト: 8080)
- `OPENAPI_SPEC` - Mock API用のOpenAPI specパス (デフォルト: ./petstore.yaml)

## MCP Clientからの検証方法

サーバを http://localhost:3030/mcp で接続できる前提で、以下のことが行えます

### mcp inspector

`pnpm run debug:inspector` によるinspectorでの検証

### Claude Code

claude codeで接続する場合には、以下のコマンドで確認が行えます

```sh
$ claude mcp add --transport http example http://localhost:3030/mcp
$ claude
claude> /mcp
```
