// 生成されたAPI実行コードにOAuth2のBearerトークンを強制的に注入する

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import {
  executeApiTool as generatedExecuteApiTool,
  type McpToolDefinition,
} from './__generated__/index.js'
import { getAccessToken, isOAuth2Enabled } from './auth/oauth2-client.js'

// ツール実行時に自動的にBearerトークンを付与する
export async function executeApiTool(
  toolName: string,
  definition: McpToolDefinition,
  toolArgs: Record<string, unknown>,
  allSecuritySchemes: Record<string, any>,
): Promise<CallToolResult> {
  // OAuth2が無効なら通常通り実行
  if (!isOAuth2Enabled()) {
    return generatedExecuteApiTool(toolName, definition, toolArgs, allSecuritySchemes)
  }

  const token = await getAccessToken()

  // トークン取得失敗時も通常通り実行（認証なし）
  if (!token) {
    console.error('OAuth2: Token acquisition failed, proceeding without auth')
    return generatedExecuteApiTool(toolName, definition, toolArgs, allSecuritySchemes)
  }

  // Bearerトークンを強制注入するために偽のsecurity定義を作る
  const forcedSecuritySchemes = {
    __bearer__: { type: 'http', scheme: 'bearer' },
  }

  // 生成コードは環境変数からトークンを読むので一時的にセット
  process.env.BEARER_TOKEN___BEARER__ = token

  // security requirementsを上書きしてBearerトークンを必須にする
  const modifiedDefinition: McpToolDefinition = {
    ...definition,
    securityRequirements: [[{ __bearer__: [] }]],
  }

  const result = await generatedExecuteApiTool(
    toolName,
    modifiedDefinition,
    toolArgs,
    forcedSecuritySchemes,
  )

  // 実行後は環境変数をクリーンアップ
  delete process.env.BEARER_TOKEN___BEARER__

  return result
}
