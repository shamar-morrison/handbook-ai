import type { AskError, AskResult } from '../shared/api.ts'
import { getToken } from './turnstile.ts'

export type AskReply = { ok: true; result: AskResult } | { ok: false; error: AskError }

const offline: AskError = { error: 'unavailable', message: "We couldn't reach the demo. Check your connection and try again." }
const unchecked: AskError = { error: 'check_failed', message: "We couldn't confirm you're human. Reload the page and try again." }

export async function askQuestion(
  question: string,
  widget: HTMLElement,
  onInteraction: (needed: boolean) => void,
): Promise<AskReply> {
  let token: string
  try {
    token = await getToken(widget, onInteraction)
  } catch {
    return { ok: false, error: unchecked }
  }
  try {
    const response = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, token }),
    })
    const body: unknown = await response.json()
    return response.ok ? { ok: true, result: body as AskResult } : { ok: false, error: body as AskError }
  } catch {
    return { ok: false, error: offline }
  }
}
