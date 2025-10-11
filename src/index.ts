import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StreamableHTTPTransport } from '@hono/mcp'
import { Hono } from 'hono'
import { serve } from '@hono/node-server'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
  type CallToolResult,
  type CallToolRequest,
} from '@modelcontextprotocol/sdk/types.js'
import {
  toolDefinitionMap,
  securitySchemes,
  stats,
} from './__generated__/index.js'
import { executeApiTool } from './api-executor.js'
import { isOAuth2Configured } from './auth/oauth2-client.js'

/**
 * MCP Server instance
 */
const server = new Server(
  { name: 'mcp-openapi-oauth2', version: '1.0.0' },
  { capabilities: { tools: {} } },
)

/**
 * List all available tools
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  const toolsForClient: Tool[] = Array.from(toolDefinitionMap.values()).map(
    (def) => ({
      name: def.name,
      description: def.description,
      inputSchema: def.inputSchema,
    }),
  )
  return { tools: toolsForClient }
})

/**
 * Execute a tool
 */
server.setRequestHandler(
  CallToolRequestSchema,
  async (request: CallToolRequest): Promise<CallToolResult> => {
    const { name: toolName, arguments: toolArgs } = request.params
    const toolDefinition = toolDefinitionMap.get(toolName)

    if (!toolDefinition) {
      console.error(`Error: Unknown tool requested: ${toolName}`)
      return {
        content: [
          { type: 'text', text: `Error: Unknown tool requested: ${toolName}` },
        ],
      }
    }

    return await executeApiTool(
      toolName,
      toolDefinition,
      toolArgs ?? {},
      securitySchemes,
    )
  },
)

/**
 * Setup Streamable HTTP server
 */
async function setupStreamableHttpServer() {
  const transport = new StreamableHTTPTransport()
  await server.connect(transport)

  const app = new Hono()

  // Health check endpoint
  app.get('/health', (c) => {
    return c.json({ status: 'ok', timestamp: new Date().toISOString() })
  })

  // MCP endpoint
  app.all('/mcp', async (c) => {
    return transport.handleRequest(c)
  })

  const PORT = Number(process.env.PORT) || 3030

  serve({
    fetch: app.fetch,
    port: PORT,
  })

  console.error('MCP Server starting...')
  console.error('Server: mcp-openapi-oauth2 v1.0.0')
  console.error('Transport: StreamableHTTP')
  console.error(`OAuth2: ${isOAuth2Configured() ? 'Enabled' : 'Disabled'}`)
  console.error(`Listening on http://localhost:${PORT}`)
  console.error(`MCP endpoint: http://localhost:${PORT}/mcp`)
  console.error(`Health check: http://localhost:${PORT}/health`)
  console.error(`Tools loaded: ${stats.totalTools} (${Object.entries(stats.bySpec).map(([name, count]) => `${name}: ${count}`).join(', ')})`)
}

/**
 * Cleanup function for graceful shutdown
 */
async function cleanup() {
  console.error('Shutting down MCP server...')
  process.exit(0)
}

// Register signal handlers
process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

// Start the server
setupStreamableHttpServer().catch((error) => {
  console.error('Fatal error in main execution:', error)
  process.exit(1)
})
