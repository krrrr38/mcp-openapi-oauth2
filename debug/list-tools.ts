#!/usr/bin/env tsx
/**
 * Debug tool to list tools from MCP server using StreamableHTTP transport
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

async function main() {
  const serverUrl = process.env.MCP_SERVER_URL || 'http://localhost:3030/mcp'

  console.log('Connecting to MCP server...')
  console.log(`Server URL: ${serverUrl}\n`)

  const client = new Client(
    {
      name: 'mcp-debug-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    },
  )

  try {
    const transport = new StreamableHTTPClientTransport(new URL(serverUrl))
    await client.connect(transport)

    console.log('✅ Connected to MCP server\n')

    // List tools
    console.log('Listing tools...')
    const response = await client.listTools()

    console.log(`\nFound ${response.tools.length} tool(s):\n`)

    for (const tool of response.tools) {
      console.log('─────────────────────────────────────')
      console.log(`Name:        ${tool.name}`)
      console.log(`Description: ${tool.description || '(none)'}`)
      if (tool.inputSchema) {
        console.log(`Input Schema:`)
        console.log(JSON.stringify(tool.inputSchema, null, 2))
      }
    }

    console.log('─────────────────────────────────────\n')

    await client.close()
    console.log('✅ Disconnected')
  } catch (error) {
    console.error('❌ Error:', error)
    process.exit(1)
  }
}

main()
