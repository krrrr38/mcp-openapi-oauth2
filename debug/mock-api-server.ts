#!/usr/bin/env tsx
/**
 * Generic mock API server for any OpenAPI spec
 * Automatically generates random data based on the schema
 */
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import SwaggerParser from '@apidevtools/swagger-parser'
import * as OpenAPISampler from 'openapi-sampler'
import type { OpenAPIV3 } from 'openapi-types'

const SPEC_PATH = process.env.OPENAPI_SPEC || './specs/petstore.yaml'
const PORT = Number(process.env.MOCK_API_PORT) || 8080

async function main() {
  // Parse OpenAPI spec
  console.log(`Loading OpenAPI spec from: ${SPEC_PATH}`)
  const api = (await SwaggerParser.dereference(SPEC_PATH)) as OpenAPIV3.Document

  const app = new Hono()

  // Health check
  app.get('/health', (c) => {
    return c.json({ status: 'ok' })
  })

  // Generate routes from OpenAPI spec
  if (api.paths) {
    for (const [path, pathItem] of Object.entries(api.paths)) {
      if (!pathItem) continue

      const operations = pathItem as OpenAPIV3.PathItemObject

      // Handle GET operations
      if (operations.get) {
        const operation = operations.get
        const honoPath = path.replace(/{([^}]+)}/g, ':$1') // Convert {id} to :id

        app.get(honoPath, (c) => {
          // Get successful response schema (200 or first 2xx)
          const responses = operation.responses
          const successResponse =
            (responses?.['200'] as OpenAPIV3.ResponseObject) ||
            (Object.entries(responses || {}).find(([code]) =>
              code.startsWith('2'),
            )?.[1] as OpenAPIV3.ResponseObject)

          if (!successResponse) {
            return c.json({ message: 'No response schema defined' })
          }

          // Get schema from response
          const content = successResponse.content
          const jsonContent = content?.['application/json'] as OpenAPIV3.MediaTypeObject | undefined
          const schema = jsonContent?.schema as OpenAPIV3.SchemaObject | undefined

          if (!schema) {
            return c.json({ message: 'No schema found' })
          }

          // Generate sample data from schema
          try {
            const sample = OpenAPISampler.sample(schema, {}, api)
            return c.json(sample)
          } catch (error) {
            console.error(`Error generating sample for ${path}:`, error)
            return c.json({ error: 'Failed to generate sample' }, 500)
          }
        })

        console.log(`  Registered: GET ${honoPath}`)
      }

      // You can add POST, PUT, DELETE handlers here similarly
    }
  }

  // Start server
  serve({
    fetch: app.fetch,
    port: PORT,
  })

  console.log(`\nMock API Server running on http://localhost:${PORT}`)
  console.log(`OpenAPI spec: ${SPEC_PATH}`)
}

main().catch((error) => {
  console.error('Failed to start mock server:', error)
  process.exit(1)
})
