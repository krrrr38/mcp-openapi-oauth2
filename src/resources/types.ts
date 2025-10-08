import type { Resource } from '@modelcontextprotocol/sdk/types.js'

/**
 * Resource definition with handler
 */
export type ResourceDefinition = Resource & {
  /**
   * Handler function to fetch the actual resource data
   * @param uri - The resource URI
   * @returns The resource content as a JSON string
   */
  handler: (uri: string) => Promise<string>
}

/**
 * Metadata extracted from OpenAPI operation
 */
export type OperationMetadata = {
  operationId: string
  method: string
  path: string
  summary?: string
  description?: string
  tags?: string[]
}
