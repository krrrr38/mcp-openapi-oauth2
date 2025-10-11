// OAuth2 Client Credentials Flowでアクセストークンを取得・キャッシュする

import axios from 'axios'

interface TokenCache {
  token: string
  expiresAt: number
}

// メモリ上にトークンをキャッシュ（サーバ起動中は複数リクエストで使い回す）
let cache: TokenCache | null = null

// アクセストークンを取得（キャッシュがあれば再利用）
export async function getAccessToken(): Promise<string | null> {
  const { OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET, OAUTH_TOKEN_URL, OAUTH_SCOPES } = process.env

  // 環境変数が未設定ならOAuth2は無効
  if (!OAUTH_CLIENT_ID || !OAUTH_CLIENT_SECRET || !OAUTH_TOKEN_URL) {
    return null
  }

  // キャッシュが有効期限内なら再利用
  if (cache && cache.expiresAt > Date.now()) {
    return cache.token
  }

  try {
    const formData = new URLSearchParams({
      grant_type: 'client_credentials',
      ...(OAUTH_SCOPES && { scope: OAUTH_SCOPES }),
    })

    const { data } = await axios.post(OAUTH_TOKEN_URL, formData, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${OAUTH_CLIENT_ID}:${OAUTH_CLIENT_SECRET}`).toString('base64')}`,
      },
    })

    if (!data.access_token) {
      console.error('OAuth2: No access_token in response')
      return null
    }

    // トークンをキャッシュ（期限の1分前に失効扱いにして安全マージンを持たせる）
    cache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 60000,
    }

    console.error(`OAuth2: Token acquired (expires in ${data.expires_in || 3600}s)`)
    return cache.token
  } catch (error) {
    console.error(
      `OAuth2: Failed to acquire token - ${error instanceof Error ? error.message : String(error)}`,
    )
    return null
  }
}

// OAuth2が有効かどうかをチェック（必要な環境変数が揃っているか）
export function isOAuth2Enabled(): boolean {
  return !!(
    process.env.OAUTH_CLIENT_ID &&
    process.env.OAUTH_CLIENT_SECRET &&
    process.env.OAUTH_TOKEN_URL
  )
}
