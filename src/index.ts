import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'

// Create MCP server
const server = new Server(
  {
    name: 'mcp-openapi-oauth2',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  },
)

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'echo',
        description: 'Echo back the input message',
        inputSchema: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: 'Message to echo back',
            },
          },
          required: ['message'],
        },
      },
    ],
  }
})

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === 'echo') {
    const message = String(request.params.arguments?.message ?? '')
    return {
      content: [
        {
          type: 'text',
          text: `Echo: ${message}`,
        },
      ],
    }
  }

  throw new Error(`Unknown tool: ${request.params.name}`)
})

// Start server with stdio transport
const transport = new StdioServerTransport()
await server.connect(transport)
