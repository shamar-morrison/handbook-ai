import { LIVE_SITE_KEY } from '../shared/turnstile-key.ts'

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string
  remove(widgetId: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

// Cloudflare's public test key always passes. The Worker only accepts it on localhost.
const SITE_KEY = import.meta.env.DEV ? '1x00000000000000000000AA' : LIVE_SITE_KEY
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let loading: Promise<TurnstileApi> | undefined

export function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not start')))
    script.onerror = () => {
      script.remove()
      loading = undefined
      reject(new Error('Turnstile did not load'))
    }
    document.head.append(script)
  })
  return loading
}

/**
 * Tokens work once, so every question gets a new one. Most visitors never see the widget.
 * `onInteraction` reports when it's waiting for the visitor to tick its box.
 */
export async function getToken(container: HTMLElement, onInteraction: (needed: boolean) => void): Promise<string> {
  const turnstile = await loadTurnstile()
  let widgetId: string | undefined
  try {
    return await new Promise<string>((resolve, reject) => {
      widgetId = turnstile.render(container, {
        sitekey: SITE_KEY,
        action: 'ask',
        appearance: 'interaction-only',
        size: 'flexible',
        // Match the theme switcher. 'auto' would only follow the visitor's system.
        theme: { Light: 'light', Dark: 'dark' }[document.documentElement.dataset.theme ?? ''] ?? 'auto',
        callback: resolve,
        'before-interactive-callback': () => onInteraction(true),
        'after-interactive-callback': () => onInteraction(false),
        'error-callback': () => {
          reject(new Error('Turnstile check failed'))
          return true
        },
        'timeout-callback': () => reject(new Error('Turnstile check timed out')),
      })
    })
  } finally {
    if (widgetId) turnstile.remove(widgetId)
  }
}
