import { writeFile } from 'node:fs/promises'
import { parseOpenAPISpec } from './parse-openapi.js'

/**
 * Generate TypeScript code for resource definitions
 */
async function generateResources() {
  const operations = await parseOpenAPISpec('./petstore.yaml')

  // Generate resource definitions code
  const code = `// Auto-generated from OpenAPI spec
// Do not edit manually
import type { ResourceDefinition } from './types.js'

export const resources: ResourceDefinition[] = [
${operations
  .map((op) => {
    const uriTemplate = `petstore://${op.path.replace(/\{/g, '{')}`
    return `  {
    uri: '${uriTemplate}',
    name: '${op.summary ?? op.operationId}',
    description: '${op.description ?? op.summary ?? `Get ${op.path}`}',
    mimeType: 'application/json',
    handler: async (uri: string) => {
      // TODO: Implement actual API call with OAuth2
      // For now, return placeholder data
      return JSON.stringify({
        operationId: '${op.operationId}',
        method: '${op.method}',
        path: '${op.path}',
        uri,
      })
    },
  }`
  })
  .join(',\n')}
]
`

  await writeFile('./src/resources/index.ts', code, 'utf-8')
  console.log(`✅ Generated ${operations.length} resource(s) -> src/resources/index.ts`)
}

generateResources().catch((error) => {
  console.error('Failed to generate resources:', error)
  process.exit(1)
})
