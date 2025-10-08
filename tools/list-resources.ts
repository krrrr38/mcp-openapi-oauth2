#!/usr/bin/env tsx
/**
 * Debug tool to list resources from MCP server using StreamableHTTP transport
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

    // List resources
    console.log('Listing resources...')
    const response = await client.listResources()

    console.log(`\nFound ${response.resources.length} resource(s):\n`)

    for (const resource of response.resources) {
      console.log('─────────────────────────────────────')
      console.log(`URI:         ${resource.uri}`)
      console.log(`Name:        ${resource.name}`)
      console.log(`Description: ${resource.description || '(none)'}`)
      console.log(`MIME Type:   ${resource.mimeType || '(none)'}`)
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
