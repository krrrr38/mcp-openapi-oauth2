# MCP OpenAPI OAuth2 Server

OpenAPI spec から MCP ツールを自動生成するサーバー。

## セットアップ

### ローカル開発

```bash
pnpm install
pnpm run generate  # OpenAPI からツール生成
pnpm run dev       # サーバー起動 (http://localhost:3030)
```

### Docker

Dockerイメージはビルド時に `specs/` ディレクトリのOpenAPI仕様をコピーしてツールを生成します。

**1. OpenAPI仕様の準備:**

`specs/` ディレクトリに以下を配置：
- `specs-config.json` - ツール生成設定
- OpenAPI YAML/JSON ファイル

`specs/specs-config.json` の例:
```json
[
  {
    "name": "myapi",
    "spec": "./specs/my-api.yaml",
    "baseUrl": "https://api.example.com"
  }
]
```

**2. ビルド:**

```bash
docker build -t mcp-openapi-oauth2 .
```

異なるOpenAPI仕様を使う場合は、`specs/` を編集して再ビルドしてください。

**3. 起動:**

```bash
# 基本起動
docker run -d -p 3030:3030 \
  -e API_BASE_URL=https://api.example.com \
  mcp-openapi-oauth2

# OAuth2認証付き
docker run -d -p 3030:3030 \
  -e API_BASE_URL=https://api.example.com \
  -e OAUTH_CLIENT_ID=your-client-id \
  -e OAUTH_CLIENT_SECRET=your-client-secret \
  -e OAUTH_TOKEN_URL=https://auth.example.com/oauth/token \
  -e OAUTH_SCOPES="read write" \
  mcp-openapi-oauth2
```

**4. ヘルスチェック:**

```bash
curl http://localhost:3030/health
```

## コマンド

### 開発

- `pnpm run generate` - OpenAPI からツールを生成
  - `specs/specs-config.json` から設定を読み込み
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
specs/                     # OpenAPI仕様ファイル（Dockerボリュームマウント対象）
├── specs-config.json      # ツール生成設定
├── petstore.yaml          # サンプル: Petstore API
└── todo.yaml              # サンプル: Todo API

src/
├── index.ts               # サーバー (Hono + StreamableHTTP)
├── api-executor.ts        # OAuth2トークン注入ラッパー
├── auth/
│   └── oauth2-client.ts   # OAuth2 Client Credentials Flow
├── generator/             # OpenAPI → ツール生成
│   └── generate-from-openapi.ts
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

## OAuth2 認証

OAuth2 Client Credentials Flow をサポート。環境変数を設定すると、全リクエストに `Authorization: Bearer ${token}` が自動付与されます。

```bash
export OAUTH_CLIENT_ID="your-client-id"
export OAUTH_CLIENT_SECRET="your-client-secret"
export OAUTH_TOKEN_URL="https://auth.example.com/oauth/token"
export OAUTH_SCOPES="read write"  # オプション

pnpm run dev
```

- トークンは自動取得・キャッシュ・更新
- 複数の OpenAPI spec で同じトークンを共有
- 環境変数未設定の場合は認証なしで動作

## 環境変数

### サーバー設定

- `PORT` - MCPサーバーのポート (デフォルト: 3030)
- `API_BASE_URL` - 接続先APIのベースURL (デフォルト: http://localhost:8080)

### OAuth2 認証（オプション）

- `OAUTH_CLIENT_ID` - OAuth2 クライアント ID
- `OAUTH_CLIENT_SECRET` - OAuth2 クライアントシークレット
- `OAUTH_TOKEN_URL` - OAuth2 トークンエンドポイント URL
- `OAUTH_SCOPES` - OAuth2 スコープ（スペース区切り、オプション）

### デバッグ用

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
