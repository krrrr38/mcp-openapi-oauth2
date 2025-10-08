import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPTransport } from '@hono/mcp'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import { resources } from './resources/index.js'

// Create MCP server
const mcpServer = new McpServer(
  {
    name: 'mcp-openapi-oauth2',
    version: '1.0.0',
  },
  {
    capabilities: {
      resources: {},
    },
  },
)

// Register resources using McpServer's resource() method
for (const r of resources) {
  mcpServer.resource(
    r.name,
    r.uri,
    {
      description: r.description,
      mimeType: r.mimeType,
    },
    async (uri) => {
      const content = await r.handler(uri.toString())
      return {
        contents: [
          {
            uri: uri.toString(),
            mimeType: r.mimeType,
            text: content,
          },
        ],
      }
    },
  )
}

// Create Hono app
const app = new Hono()

// Health check endpoint
app.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// MCP endpoint with StreamableHTTPTransport
app.all('/mcp', async (c) => {
  const transport = new StreamableHTTPTransport()
  await mcpServer.connect(transport)
  return transport.handleRequest(c)
})

// Start server
const PORT = Number(process.env.PORT) || 3030

serve({
  fetch: app.fetch,
  port: PORT,
})

console.error('MCP Server starting...')
console.error(`Server: mcp-openapi-oauth2 v1.0.0`)
console.error(`Transport: StreamableHTTP`)
console.error(`Listening on http://localhost:${PORT}`)
console.error(`MCP endpoint: http://localhost:${PORT}/mcp`)
console.error(`Health check: http://localhost:${PORT}/health`)
