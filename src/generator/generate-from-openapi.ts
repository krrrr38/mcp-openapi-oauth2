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

/**
 * Extract tool definitions from generated index.ts
 */
function extractToolDefinitionMap(content: string): string | null {
  const match = content.match(/const toolDefinitionMap[^=]*=\s*new Map\(([\s\S]*?)\);/)
  return match ? match[1] : null
}

/**
 * Extract security schemes from generated index.ts
 */
function extractSecuritySchemes(content: string): Record<string, any> {
  const match = content.match(/const securitySchemes\s*=\s*(\{[\s\S]*?\});/)
  if (!match) return {}

  try {
    // biome-ignore lint/security/noGlobalEval: Required for parsing generated code
    return eval(`(${match[1]})`)
  } catch {
    return {}
  }
}

/**
 * Extract execute API tool function and related helpers
 */
function extractExecutionFunctions(content: string): string {
  const parts: string[] = []

  // Extract TokenCacheEntry interface
  const tokenCacheStart = content.indexOf('interface TokenCacheEntry {')
  if (tokenCacheStart !== -1) {
    const tokenCacheEnd = content.indexOf('}', tokenCacheStart) + 1
    parts.push(content.substring(tokenCacheStart, tokenCacheEnd))
  }

  // Extract global declaration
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

  // Extract acquireOAuth2Token function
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

  // Extract executeApiTool function (with JSDoc)
  // Search for the JSDoc comment before executeApiTool
  const executeMarker = 'Executes an API tool with the provided arguments'
  const executeJSDocStart = content.indexOf(executeMarker)
  if (executeJSDocStart !== -1) {
    // Find the start of the JSDoc comment (go backwards to find /**)
    let jsdocStart = executeJSDocStart
    while (jsdocStart > 0 && content.substring(jsdocStart - 3, jsdocStart) !== '/**') {
      jsdocStart--
    }
    jsdocStart = jsdocStart - 3 // Include the /**

    // Find the function declaration after the marker
    const executeStart = content.indexOf('async function executeApiTool(', executeJSDocStart)
    if (executeStart !== -1) {
      // Find the end by looking for the next function or main() declaration
      // Look for the closing comment + newlines pattern that appears before next function
      const nextFunctionMarker = '\n\n/**\n * Main function' // Pattern before main()
      let endPos = content.indexOf(nextFunctionMarker, executeStart)

      if (endPos === -1) {
        // Try looking for formatApiError instead
        const formatMarker = '\n\n/**\n * Formats API errors'
        endPos = content.indexOf(formatMarker, executeStart)
      }

      if (endPos === -1) {
        return parts.join('\n\n')
      }

      // Extract from JSDoc to just before the next function
      let funcCode = content.substring(jsdocStart, endPos).trim()
      // Make it exported and add baseUrl parameter
      funcCode = funcCode.replace(
        /async function executeApiTool\(\s*toolName: string,\s*definition: McpToolDefinition,\s*toolArgs: JsonObject,\s*allSecuritySchemes: Record<string, any>\s*\)/,
        'export async function executeApiTool(\n    toolName: string,\n    definition: McpToolDefinition,\n    toolArgs: JsonObject,\n    allSecuritySchemes: Record<string, any>,\n    baseUrl: string\n)',
      )
      // Replace API_BASE_URL with baseUrl parameter
      funcCode = funcCode.replace(
        /const requestUrl = API_BASE_URL \? `\$\{API_BASE_URL\}\$\{urlPath\}` : urlPath;/,
        'const requestUrl = baseUrl ? `${baseUrl}${urlPath}` : urlPath;',
      )
      // Fix Zod v4 error type issues
      funcCode = funcCode.replace(
        /\$\{error\.errors\.map\(e => /g,
        '${(error as any).errors.map((e: any) => ',
      )
      // Fix JsonObject type issue
      funcCode = funcCode.replace(
        /validatedArgs = zodSchema\.parse\(argsToParse\);/,
        'validatedArgs = zodSchema.parse(argsToParse) as JsonObject;',
      )
      parts.push(funcCode)
    }
  }

  // Extract formatApiError function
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

  // Extract getZodSchemaFromJsonSchema function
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

/**
 * Filter tool definitions for GET methods only
 */
function filterGetTools(toolDefsString: string): { entries: string[]; count: number } {
  const entries: string[] = []

  // Split by closing bracket followed by comma and opening bracket
  const toolEntries = toolDefsString.split(/\],\s*\[/)

  for (let entry of toolEntries) {
    // Clean up the entry - remove leading/trailing brackets
    entry = entry.trim()
    while (entry.startsWith('[')) entry = entry.substring(1).trim()
    while (entry.endsWith(']')) entry = entry.substring(0, entry.length - 1).trim()

    // Check if this is a GET method
    if (entry.includes('method: "get"') || entry.includes("method: 'get'")) {
      // Ensure entry starts with the key-value pair format
      if (!entry.startsWith('[')) {
        entries.push(`  [${entry}]`)
      } else {
        entries.push(`  ${entry}`)
      }
    }
  }

  return { entries, count: entries.length }
}

/**
 * Generate tools from OpenAPI specs using openapi-mcp-generator
 */
async function generateTools() {
  console.log('🚀 Starting MCP tools generation from OpenAPI specs...\n')

  // Load specs configuration
  const configContent = await readFile('./specs/specs-config.json', 'utf-8')
  const specs: SpecConfig[] = JSON.parse(configContent)

  console.log(`📋 Found ${specs.length} OpenAPI spec(s) to process\n`)

  // Temporary directory for generation
  const tmpDir = './.tmp-generation'
  const outputDir = './src/__generated__'

  // Clean up directories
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

  // Process each spec
  for (const spec of specs) {
    console.log(`📦 Processing ${spec.name}...`)
    console.log(`   Source: ${spec.spec}`)
    console.log(`   Base URL: ${spec.baseUrl}`)

    const specTmpDir = join(tmpDir, spec.name)

    // Generate using openapi-mcp-generator (use installed version)
    const cmd = `pnpm exec openapi-mcp-generator -i ${spec.spec} -o ${specTmpDir} -b ${spec.baseUrl} -t streamable-http --force`

    try {
      await execAsync(cmd, { cwd: process.cwd() })
      console.log(`   ✓ Generated intermediate code`)
    } catch (error) {
      console.error(`   ✗ Failed to generate from ${spec.spec}:`, error)
      continue
    }

    // Read generated index.ts
    const generatedIndexPath = join(specTmpDir, 'src/index.ts')
    const generatedContent = await readFile(generatedIndexPath, 'utf-8')

    // Extract tool definitions
    const toolDefsString = extractToolDefinitionMap(generatedContent)
    if (!toolDefsString) {
      console.warn(`   ⚠ Could not extract tool definitions`)
      continue
    }

    // Filter for GET methods only
    const { entries: getToolEntries, count } = filterGetTools(toolDefsString)

    if (getToolEntries.length === 0) {
      console.warn(`   ⚠ No GET methods found, skipping`)
      continue
    }

    // Create spec-specific output directory
    const specOutputDir = join(outputDir, spec.name)
    await mkdir(specOutputDir, { recursive: true })

    // Generate spec-specific index.ts
    const specIndexContent = `// Auto-generated from OpenAPI spec: ${spec.name}
// Source: ${spec.spec}
// Base URL: ${spec.baseUrl}
// Do not edit manually

/**
 * Interface for MCP Tool Definition
 */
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

/**
 * Tool definitions for ${spec.name}
 */
export const toolDefinitionMap: Map<string, McpToolDefinition> = new Map([
${getToolEntries.join(',\n')}
])

/**
 * Base URL for ${spec.name} API
 */
export const API_BASE_URL = '${spec.baseUrl}'
`

    await writeFile(join(specOutputDir, 'index.ts'), specIndexContent, 'utf-8')
    console.log(`   ✓ Created ${spec.name}/index.ts with ${count} GET tool(s)`)

    // Extract and merge security schemes
    const schemes = extractSecuritySchemes(generatedContent)
    Object.assign(allSecuritySchemes, schemes)

    specInfos.push({ name: spec.name, toolCount: count })
  }

  // Create common directory
  const commonDir = join(outputDir, 'common')
  await mkdir(commonDir, { recursive: true })

  // Read the generated index.ts to extract execution functions
  // We'll use the first spec's generated code as the source
  const firstSpecDir = join(tmpDir, specs[0].name, 'src/index.ts')
  const sampleContent = await readFile(firstSpecDir, 'utf-8')

  const executionFunctions = extractExecutionFunctions(sampleContent)

  // Generate common/executor.ts with execution logic
  const executorContent = `// Auto-generated execution logic from openapi-mcp-generator
// Do not edit manually

import { z, ZodError } from 'zod'
import { jsonSchemaToZod } from 'json-schema-to-zod'
import axios, { type AxiosRequestConfig, type AxiosError } from 'axios'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

/**
 * Type definition for JSON objects
 */
type JsonObject = Record<string, any>

/**
 * Interface for MCP Tool Definition
 */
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

  // Generate common/security.ts with security schemes
  const securityContent = `// Auto-generated security schemes from OpenAPI specs
// Do not edit manually

/**
 * Security schemes from all OpenAPI specs
 */
export const securitySchemes = ${JSON.stringify(allSecuritySchemes, null, 2)}
`

  await writeFile(join(commonDir, 'security.ts'), securityContent, 'utf-8')
  console.log(`✓ Created common/security.ts with security schemes`)

  // Generate main index.ts aggregator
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

/**
 * Combined tool definition map from all specs
 */
export const toolDefinitionMap: Map<string, McpToolDefinition> = new Map([
${toolMerge}
])

/**
 * Base URLs by spec name
 */
export const baseUrls = {
${specInfos.map((info) => `  ${info.name}: ${info.name}BaseUrl`).join(',\n')}
}

/**
 * Security schemes from all specs
 */
export { securitySchemes }

/**
 * Execute an API tool with automatic baseUrl resolution
 */
export async function executeApiTool(
  toolName: string,
  definition: McpToolDefinition,
  toolArgs: Record<string, unknown>,
  allSecuritySchemes: Record<string, any>
): Promise<CallToolResult> {
  // Determine which spec this tool belongs to by checking each spec's tools
${specInfos
  .map(
    (info) => `  if (${info.name}Tools.has(toolName)) {
    return executeApiToolBase(toolName, definition, toolArgs, allSecuritySchemes, ${info.name}BaseUrl)
  }`,
  )
  .join('\n')}

  // If tool not found in any spec, use empty baseUrl
  return executeApiToolBase(toolName, definition, toolArgs, allSecuritySchemes, '')
}

/**
 * Tool statistics
 */
export const stats = {
  totalTools: toolDefinitionMap.size,
  bySpec: {
${specInfos.map((info) => `    ${info.name}: ${info.toolCount}`).join(',\n')}
  }
}
`

  await writeFile(join(outputDir, 'index.ts'), indexContent, 'utf-8')
  console.log(`✓ Created index.ts aggregator\n`)

  // Clean up tmp directory
  await rm(tmpDir, { recursive: true, force: true })

  // Print summary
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
