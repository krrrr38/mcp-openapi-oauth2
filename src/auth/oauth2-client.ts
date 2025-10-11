/**
 * OAuth2 Client Credentials Flow implementation
 * Manages token acquisition and caching for API requests
 */

import axios from 'axios'

interface TokenCacheEntry {
  token: string
  expiresAt: number
}

// Global token cache
let tokenCache: TokenCacheEntry | null = null

/**
 * Get OAuth2 configuration from environment variables
 */
function getOAuth2Config() {
  const clientId = process.env.OAUTH_CLIENT_ID
  const clientSecret = process.env.OAUTH_CLIENT_SECRET
  const tokenUrl = process.env.OAUTH_TOKEN_URL
  const scopes = process.env.OAUTH_SCOPES

  if (!clientId || !clientSecret || !tokenUrl) {
    return null
  }

  return { clientId, clientSecret, tokenUrl, scopes }
}

/**
 * Acquire OAuth2 access token using Client Credentials Flow
 * Automatically caches tokens and reuses them until they expire
 */
export async function acquireAccessToken(): Promise<string | null> {
  const config = getOAuth2Config()

  if (!config) {
    console.error('OAuth2 credentials not configured. Set OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET, and OAUTH_TOKEN_URL environment variables.')
    return null
  }

  // Check cached token
  const now = Date.now()
  if (tokenCache && tokenCache.expiresAt > now) {
    const remainingSeconds = Math.floor((tokenCache.expiresAt - now) / 1000)
    console.error(`Using cached OAuth2 token (expires in ${remainingSeconds} seconds)`)
    return tokenCache.token
  }

  try {
    // Prepare token request
    const formData = new URLSearchParams()
    formData.append('grant_type', 'client_credentials')

    if (config.scopes) {
      formData.append('scope', config.scopes)
    }

    console.error(`Requesting OAuth2 token from ${config.tokenUrl}`)

    // Make token request
    const response = await axios({
      method: 'POST',
      url: config.tokenUrl,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`
      },
      data: formData.toString()
    })

    const { access_token, expires_in } = response.data

    if (!access_token) {
      console.error('OAuth2 token response missing access_token')
      return null
    }

    const expiresIn = expires_in || 3600 // Default to 1 hour

    // Cache token (expire 1 minute early to be safe)
    tokenCache = {
      token: access_token,
      expiresAt: now + (expiresIn * 1000) - 60000
    }

    console.error(`Successfully acquired OAuth2 token (expires in ${expiresIn} seconds)`)
    return access_token

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    console.error(`Failed to acquire OAuth2 token: ${errorMessage}`)
    return null
  }
}

/**
 * Check if OAuth2 is configured
 */
export function isOAuth2Configured(): boolean {
  return getOAuth2Config() !== null
}
