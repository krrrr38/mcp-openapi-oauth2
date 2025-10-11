import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises'
import { exec } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const execAsync = promisify(exec)

interface SpecConfig {
  name: string
  spec: string
  baseUrl: string
}

// 生成されたindex.tsからツール定義を抽出
function extractToolDefinitionMap(content: string): string | null {
  const match = content.match(/const toolDefinitionMap[^=]*=\s*new Map\(([\s\S]*?)\);/)
  return match ? match[1] : null
}

// 生成されたindex.tsからセキュリティスキームを抽出
function extractSecuritySchemes(content: string): Record<string, any> {
  const match = content.match(/const securitySchemes\s*=\s*(\{[\s\S]*?\});/)
  if (!match) return {}

  try {
    // biome-ignore lint/security/noGlobalEval: 生成コードのパースに必要
    return eval(`(${match[1]})`)
  } catch {
    return {}
  }
}

// API実行関数と関連ヘルパー関数を抽出
function extractExecutionFunctions(content: string): string {
  const parts: string[] = []

  // TokenCacheEntry interfaceを抽出
  const tokenCacheStart = content.indexOf('interface TokenCacheEntry {')
  if (tokenCacheStart !== -1) {
    const tokenCacheEnd = content.indexOf('}', tokenCacheStart) + 1
    parts.push(content.substring(tokenCacheStart, tokenCacheEnd))
  }

  // global宣言を抽出
  const globalDeclStart = content.indexOf('declare global {')
  if (globalDeclStart !== -1) {
    let braceCount = 0
    let endPos = globalDeclStart
    for (let i = globalDeclStart; i < content.length; i++) {
      if (content[i] === '{') braceCount++
      else if (content[i] === '}') {
        braceCount--
        if (braceCount === 0) {
          endPos = i + 1
          break
        }
      }
    }
    parts.push(content.substring(globalDeclStart, endPos))
  }

  // acquireOAuth2Token関数を抽出
  const acquireStart = content.indexOf('async function acquireOAuth2Token(')
  if (acquireStart !== -1) {
    let braceCount = 0
    let endPos = acquireStart
    for (let i = acquireStart; i < content.length; i++) {
      if (content[i] === '{') braceCount++
      else if (content[i] === '}') {
        braceCount--
        if (braceCount === 0) {
          endPos = i + 1
          break
        }
      }
    }
    parts.push(content.substring(acquireStart, endPos))
  }

  // executeApiTool関数（JSDoc付き）を抽出
  const executeMarker = 'Executes an API tool with the provided arguments'
  const executeJSDocStart = content.indexOf(executeMarker)
  if (executeJSDocStart !== -1) {
    // JSDocコメントの開始位置を見つける（後方に/**を探す）
    let jsdocStart = executeJSDocStart
    while (jsdocStart > 0 && content.substring(jsdocStart - 3, jsdocStart) !== '/**') {
      jsdocStart--
    }
    jsdocStart = jsdocStart - 3 // /**を含める

    // マーカーの後の関数宣言を見つける
    const executeStart = content.indexOf('async function executeApiTool(', executeJSDocStart)
    if (executeStart !== -1) {
      // 次の関数またはmain()宣言を探して終了位置を見つける
      const nextFunctionMarker = '\n\n/**\n * Main function'
      let endPos = content.indexOf(nextFunctionMarker, executeStart)

      if (endPos === -1) {
        // formatApiErrorを代わりに探す
        const formatMarker = '\n\n/**\n * Formats API errors'
        endPos = content.indexOf(formatMarker, executeStart)
      }

      if (endPos === -1) {
        return parts.join('\n\n')
      }

      // JSDocから次の関数の直前まで抽出
      let funcCode = content.substring(jsdocStart, endPos).trim()
      // exportedにしてbaseUrlパラメータを追加
      funcCode = funcCode.replace(
        /async function executeApiTool\(\s*toolName: string,\s*definition: McpToolDefinition,\s*toolArgs: JsonObject,\s*allSecuritySchemes: Record<string, any>\s*\)/,
        'export async function executeApiTool(\n    toolName: string,\n    definition: McpToolDefinition,\n    toolArgs: JsonObject,\n    allSecuritySchemes: Record<string, any>,\n    baseUrl: string\n)',
      )
      // API_BASE_URLをbaseUrlパラメータに置換
      funcCode = funcCode.replace(
        /const requestUrl = API_BASE_URL \? `\$\{API_BASE_URL\}\$\{urlPath\}` : urlPath;/,
        'const requestUrl = baseUrl ? `${baseUrl}${urlPath}` : urlPath;',
      )
      // Zod v4のエラー型の問題を修正
      funcCode = funcCode.replace(
        /\$\{error\.errors\.map\(e => /g,
        '${(error as any).errors.map((e: any) => ',
      )
      // JsonObject型の問題を修正
      funcCode = funcCode.replace(
        /validatedArgs = zodSchema\.parse\(argsToParse\);/,
        'validatedArgs = zodSchema.parse(argsToParse) as JsonObject;',
      )
      parts.push(funcCode)
    }
  }

  // formatApiError関数を抽出
  const formatStart = content.indexOf('function formatApiError(')
  if (formatStart !== -1) {
    let braceCount = 0
    let endPos = formatStart
    for (let i = formatStart; i < content.length; i++) {
      if (content[i] === '{') braceCount++
      else if (content[i] === '}') {
        braceCount--
        if (braceCount === 0) {
          endPos = i + 1
          break
        }
      }
    }
    parts.push(content.substring(formatStart, endPos))
  }

  // getZodSchemaFromJsonSchema関数を抽出
  const getZodStart = content.indexOf('function getZodSchemaFromJsonSchema(')
  if (getZodStart !== -1) {
    let braceCount = 0
    let endPos = getZodStart
    for (let i = getZodStart; i < content.length; i++) {
      if (content[i] === '{') braceCount++
      else if (content[i] === '}') {
        braceCount--
        if (braceCount === 0) {
          endPos = i + 1
          break
        }
      }
    }
    parts.push(content.substring(getZodStart, endPos))
  }

  return parts.join('\n\n')
}

// GETメソッドのツール定義のみをフィルタリング
function filterGetTools(toolDefsString: string): { entries: string[]; count: number } {
  const entries: string[] = []

  // 閉じ括弧とカンマと開き括弧で分割
  const toolEntries = toolDefsString.split(/\],\s*\[/)

  for (let entry of toolEntries) {
    // エントリをクリーンアップ（前後の括弧を削除）
    entry = entry.trim()
    while (entry.startsWith('[')) entry = entry.substring(1).trim()
    while (entry.endsWith(']')) entry = entry.substring(0, entry.length - 1).trim()

    // GETメソッドかチェック
    if (entry.includes('method: "get"') || entry.includes("method: 'get'")) {
      // エントリがkey-valueペア形式で始まるようにする
      if (!entry.startsWith('[')) {
        entries.push(`  [${entry}]`)
      } else {
        entries.push(`  ${entry}`)
      }
    }
  }

  return { entries, count: entries.length }
}

// openapi-mcp-generatorを使ってOpenAPI仕様からツールを生成
async function generateTools() {
  console.log('🚀 Starting MCP tools generation from OpenAPI specs...\n')

  // 仕様設定を読み込み
  const configContent = await readFile('./specs/specs-config.json', 'utf-8')
  const specs: SpecConfig[] = JSON.parse(configContent)

  console.log(`📋 Found ${specs.length} OpenAPI spec(s) to process\n`)

  // 生成用の一時ディレクトリ
  const tmpDir = './.tmp-generation'
  const outputDir = './src/__generated__'

  // ディレクトリをクリーンアップ
  if (existsSync(tmpDir)) {
    await rm(tmpDir, { recursive: true, force: true })
  }
  if (existsSync(outputDir)) {
    await rm(outputDir, { recursive: true, force: true })
  }

  await mkdir(tmpDir, { recursive: true })
  await mkdir(outputDir, { recursive: true })

  const allSecuritySchemes: Record<string, any> = {}
  const specInfos: Array<{ name: string; toolCount: number }> = []

  // 各仕様を処理
  for (const spec of specs) {
    console.log(`📦 Processing ${spec.name}...`)
    console.log(`   Source: ${spec.spec}`)
    console.log(`   Base URL: ${spec.baseUrl}`)

    const specTmpDir = join(tmpDir, spec.name)

    // openapi-mcp-generatorを使って生成（インストール済みバージョンを使用）
    const cmd = `pnpm exec openapi-mcp-generator -i ${spec.spec} -o ${specTmpDir} -b ${spec.baseUrl} -t streamable-http --force`

    try {
      await execAsync(cmd, { cwd: process.cwd() })
      console.log(`   ✓ Generated intermediate code`)
    } catch (error) {
      console.error(`   ✗ Failed to generate from ${spec.spec}:`, error)
      continue
    }

    // 生成されたindex.tsを読み込み
    const generatedIndexPath = join(specTmpDir, 'src/index.ts')
    const generatedContent = await readFile(generatedIndexPath, 'utf-8')

    // ツール定義を抽出
    const toolDefsString = extractToolDefinitionMap(generatedContent)
    if (!toolDefsString) {
      console.warn(`   ⚠ Could not extract tool definitions`)
      continue
    }

    // GETメソッドのみフィルタリング
    const { entries: getToolEntries, count } = filterGetTools(toolDefsString)

    if (getToolEntries.length === 0) {
      console.warn(`   ⚠ No GET methods found, skipping`)
      continue
    }

    // 仕様固有の出力ディレクトリを作成
    const specOutputDir = join(outputDir, spec.name)
    await mkdir(specOutputDir, { recursive: true })

    // 仕様固有のindex.tsを生成
    const specIndexContent = `// Auto-generated from OpenAPI spec: ${spec.name}
// Source: ${spec.spec}
// Base URL: ${spec.baseUrl}
// Do not edit manually

// MCP Tool Definition用のインターフェース
export interface McpToolDefinition {
  name: string
  description: string
  inputSchema: any
  method: string
  pathTemplate: string
  executionParameters: { name: string; in: string }[]
  requestBodyContentType?: string
  securityRequirements: any[]
}

// ${spec.name}用のツール定義
export const toolDefinitionMap: Map<string, McpToolDefinition> = new Map([
${getToolEntries.join(',\n')}
])

// ${spec.name} APIのベースURL
export const API_BASE_URL = '${spec.baseUrl}'
`

    await writeFile(join(specOutputDir, 'index.ts'), specIndexContent, 'utf-8')
    console.log(`   ✓ Created ${spec.name}/index.ts with ${count} GET tool(s)`)

    // セキュリティスキームを抽出してマージ
    const schemes = extractSecuritySchemes(generatedContent)
    Object.assign(allSecuritySchemes, schemes)

    specInfos.push({ name: spec.name, toolCount: count })
  }

  // commonディレクトリを作成
  const commonDir = join(outputDir, 'common')
  await mkdir(commonDir, { recursive: true })

  // 生成されたindex.tsを読み込んで実行関数を抽出
  // 最初の仕様の生成コードをソースとして使用
  const firstSpecDir = join(tmpDir, specs[0].name, 'src/index.ts')
  const sampleContent = await readFile(firstSpecDir, 'utf-8')

  const executionFunctions = extractExecutionFunctions(sampleContent)

  // 実行ロジック付きのcommon/executor.tsを生成
  const executorContent = `// Auto-generated execution logic from openapi-mcp-generator
// Do not edit manually

import { z, ZodError } from 'zod'
import { jsonSchemaToZod } from 'json-schema-to-zod'
import axios, { type AxiosRequestConfig, type AxiosError } from 'axios'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

// JSONオブジェクトの型定義
type JsonObject = Record<string, any>

// MCP Tool Definitionのインターフェース
export interface McpToolDefinition {
  name: string
  description: string
  inputSchema: any
  method: string
  pathTemplate: string
  executionParameters: { name: string; in: string }[]
  requestBodyContentType?: string
  securityRequirements: any[]
}

${executionFunctions}
`

  await writeFile(join(commonDir, 'executor.ts'), executorContent, 'utf-8')
  console.log(`\n✓ Created common/executor.ts with execution logic`)

  // セキュリティスキーム付きのcommon/security.tsを生成
  const securityContent = `// Auto-generated security schemes from OpenAPI specs
// Do not edit manually

// 全OpenAPI仕様からのセキュリティスキーム
export const securitySchemes = ${JSON.stringify(allSecuritySchemes, null, 2)}
`

  await writeFile(join(commonDir, 'security.ts'), securityContent, 'utf-8')
  console.log(`✓ Created common/security.ts with security schemes`)

  // メインのindex.tsアグリゲータを生成
  const imports = specInfos
    .map(
      (info) =>
        `import { toolDefinitionMap as ${info.name}Tools, API_BASE_URL as ${info.name}BaseUrl } from './${info.name}/index.js'`,
    )
    .join('\n')

  const toolMerge = specInfos
    .map((info) => `  ...Array.from(${info.name}Tools.entries())`)
    .join(',\n')

  const indexContent = `// Auto-generated aggregator for all OpenAPI specs
// Do not edit manually

${imports}
import { securitySchemes } from './common/security.js'
import { executeApiTool as executeApiToolBase, type McpToolDefinition } from './common/executor.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

export type { McpToolDefinition }

// 全仕様から結合されたツール定義マップ
export const toolDefinitionMap: Map<string, McpToolDefinition> = new Map([
${toolMerge}
])

// 仕様名ごとのベースURL
export const baseUrls = {
${specInfos.map((info) => `  ${info.name}: ${info.name}BaseUrl`).join(',\n')}
}

// 全仕様からのセキュリティスキーム
export { securitySchemes }

// 自動baseUrl解決付きでAPIツールを実行
export async function executeApiTool(
  toolName: string,
  definition: McpToolDefinition,
  toolArgs: Record<string, unknown>,
  allSecuritySchemes: Record<string, any>
): Promise<CallToolResult> {
  // 各仕様のツールをチェックしてこのツールがどの仕様に属するか判定
${specInfos
  .map(
    (info) => `  if (${info.name}Tools.has(toolName)) {
    return executeApiToolBase(toolName, definition, toolArgs, allSecuritySchemes, ${info.name}BaseUrl)
  }`,
  )
  .join('\n')}

  // どの仕様にも見つからない場合は空のbaseUrlを使用
  return executeApiToolBase(toolName, definition, toolArgs, allSecuritySchemes, '')
}

// ツール統計
export const stats = {
  totalTools: toolDefinitionMap.size,
  bySpec: {
${specInfos.map((info) => `    ${info.name}: ${info.toolCount}`).join(',\n')}
  }
}
`

  await writeFile(join(outputDir, 'index.ts'), indexContent, 'utf-8')
  console.log(`✓ Created index.ts aggregator\n`)

  // 一時ディレクトリをクリーンアップ
  await rm(tmpDir, { recursive: true, force: true })

  // サマリを出力
  console.log('━'.repeat(60))
  console.log('✅ Generation complete!\n')
  console.log('📊 Summary:')
  console.log(`   Total specs processed: ${specInfos.length}`)
  console.log(
    `   Total GET tools generated: ${specInfos.reduce((sum, info) => sum + info.toolCount, 0)}`,
  )
  console.log('\n📁 Generated structure:')
  console.log(`   src/__generated__/`)
  for (const info of specInfos) {
    console.log(`   ├── ${info.name}/`)
    console.log(`   │   └── index.ts (${info.toolCount} tools)`)
  }
  console.log(`   ├── common/`)
  console.log(`   │   ├── executor.ts`)
  console.log(`   │   └── security.ts`)
  console.log(`   └── index.ts (aggregator)`)
  console.log('━'.repeat(60))
}

generateTools().catch((error) => {
  console.error('❌ Failed to generate tools:', error)
  process.exit(1)
})
