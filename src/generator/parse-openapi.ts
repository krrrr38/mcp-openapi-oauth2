import SwaggerParser from '@apidevtools/swagger-parser'
import type { OpenAPI, OpenAPIV3 } from 'openapi-types'
import type { OperationMetadata } from '../resources/types.js'

/**
 * Parse OpenAPI spec and extract GET operations
 */
export async function parseOpenAPISpec(specPath: string): Promise<OperationMetadata[]> {
  const api = (await SwaggerParser.dereference(specPath)) as OpenAPI.Document

  if (!('paths' in api)) {
    throw new Error('Invalid OpenAPI spec: no paths found')
  }

  const operations: OperationMetadata[] = []

  if (!api.paths) {
    return operations
  }

  for (const [path, pathItem] of Object.entries(api.paths)) {
    if (!pathItem) continue

    // Only process GET operations for resources
    const operation = (pathItem as OpenAPIV3.PathItemObject).get
    if (!operation) continue

    const operationId = operation.operationId ?? `get_${path.replace(/[^a-zA-Z0-9]/g, '_')}`

    operations.push({
      operationId,
      method: 'get',
      path,
      summary: operation.summary,
      description: operation.description,
      tags: operation.tags,
    })
  }

  return operations
}
