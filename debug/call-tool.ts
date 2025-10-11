#!/usr/bin/env tsx
/**
 * Debug tool to call a tool from MCP server using StreamableHTTP transport
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

async function main() {
  const serverUrl = process.env.MCP_SERVER_URL || 'http://localhost:3030/mcp'
  const toolName = process.argv[2]
  const argsJson = process.argv[3] || '{}'

  if (!toolName) {
    console.error('Usage: tsx tools/call-tool.ts <tool-name> [args-json]')
    console.error('Example: tsx tools/call-tool.ts getPetById \'{"petId": "1"}\'')
    process.exit(1)
  }

  console.log('Connecting to MCP server...')
  console.log(`Server URL: ${serverUrl}`)
  console.log(`Tool: ${toolName}`)
  console.log(`Arguments: ${argsJson}\n`)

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

    // Parse arguments
    const args = JSON.parse(argsJson)

    // Call tool
    console.log('Calling tool...')
    const response = await client.callTool({
      name: toolName,
      arguments: args,
    })

    console.log('\n─────────────────────────────────────')
    console.log('Tool Response:')
    console.log('─────────────────────────────────────')

    for (const content of response.content) {
      if (content.type === 'text') {
        console.log(content.text)
      } else {
        console.log(JSON.stringify(content, null, 2))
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
