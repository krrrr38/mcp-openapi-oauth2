/**
 * API Executor with automatic OAuth2 Bearer token injection
 * Wraps the generated executeApiTool to add authentication
 */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { executeApiTool as generatedExecuteApiTool, type McpToolDefinition } from './__generated__/index.js'
import { acquireAccessToken, isOAuth2Configured } from './auth/oauth2-client.js'

// Store token globally to inject into requests
let cachedBearerToken: string | null = null

/**
 * Execute an API tool with automatic Bearer token injection
 *
 * This wrapper:
 * 1. Acquires an OAuth2 token if configured
 * 2. Injects the token into the request by setting it in the environment
 * 3. Calls the generated executeApiTool function
 *
 * @param toolName Name of the tool to execute
 * @param definition Tool definition from generated code
 * @param toolArgs Arguments for the tool
 * @param allSecuritySchemes Security schemes (from generated code, but ignored)
 * @returns Call tool result
 */
export async function executeApiTool(
  toolName: string,
  definition: McpToolDefinition,
  toolArgs: Record<string, unknown>,
  allSecuritySchemes: Record<string, any>
): Promise<CallToolResult> {

  // If OAuth2 is configured, acquire token and inject it
  if (isOAuth2Configured()) {
    // Try to use cached token first
    if (!cachedBearerToken) {
      console.error('Acquiring OAuth2 token...')
      cachedBearerToken = await acquireAccessToken()
    }

    if (cachedBearerToken) {
      // Create a modified security scheme that forces Bearer token usage
      // This ensures the generated code will use our token
      const forcedSecuritySchemes = {
        '__forced_bearer__': {
          type: 'http',
          scheme: 'bearer'
        }
      }

      // Inject the token via environment variable
      process.env.BEARER_TOKEN___FORCED_BEARER__ = cachedBearerToken

      // Modify the definition to use our forced security scheme
      const modifiedDefinition = {
        ...definition,
        securityRequirements: [[{ '__forced_bearer__': [] }]]
      }

      // Execute with modified definition
      const result = await generatedExecuteApiTool(
        toolName,
        modifiedDefinition,
        toolArgs,
        forcedSecuritySchemes
      )

      // Clean up environment variable
      delete process.env.BEARER_TOKEN___FORCED_BEARER__

      return result
    } else {
      // Token acquisition failed
      console.error('Failed to acquire OAuth2 token, executing without authentication')
    }
  }

  // No OAuth2 configured or token acquisition failed - execute normally
  return generatedExecuteApiTool(
    toolName,
    definition,
    toolArgs,
    allSecuritySchemes
  )
}

/**
 * Clear cached token (useful for testing or forcing token refresh)
 */
export function clearTokenCache(): void {
  cachedBearerToken = null
}
