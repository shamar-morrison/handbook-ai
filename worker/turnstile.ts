const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

// Cloudflare's published test secrets. They accept any token, so they must never work in production.
const TEST_SECRET = /^[123]x0{20,}/
const isLocal = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'

/** Returns true only if Cloudflare confirms the token was issued for this site and for asking a question. */
export async function isHuman(token: string, secret: string, ip: string, hostname: string): Promise<boolean> {
  const testing = TEST_SECRET.test(secret)
  if (!secret || (testing && !isLocal(hostname))) {
    console.error('Turnstile secret is missing or is a test key')
    return false
  }
  try {
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10_000),
    })
    const result = await response.json<{ success: boolean; hostname?: string; action?: string }>()
    return result.success === true && (testing || (result.hostname === hostname && result.action === 'ask'))
  } catch (error) {
    console.error('Turnstile check failed', error)
    return false
  }
}
