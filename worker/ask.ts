import type { AskError, AskErrorCode } from '../shared/api.ts'
import { answerQuestion, type Services } from '../shared/answer-question.ts'
import { clauseById } from '../shared/handbook-content.ts'
import { MAX_QUESTION_LENGTH } from '../shared/limits.ts'
import type { QuotaGuard, RefusalReason, Reservation } from './quota.ts'
import { isHuman } from './turnstile.ts'

const MAX_BODY_BYTES = 8_000

export async function handleAsk(
  request: Request,
  env: Env,
  quota: DurableObjectNamespace<QuotaGuard>,
): Promise<Response> {
  const body = await readBody(request)
  if (!body) return fail(400, 'bad_request', `Ask a question of up to ${MAX_QUESTION_LENGTH} characters.`)

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (!(await isHuman(body.token, env.TURNSTILE_SECRET_KEY, ip, new URL(request.url).hostname))) {
    return fail(403, 'check_failed', "We couldn't confirm you're human. Please try again.")
  }

  // If the counter can't be reached, stop here. No reservation means no AI call.
  const guard = quota.getByName('site')
  let reservation: Reservation
  try {
    reservation = await guard.reserve(ip)
  } catch (error) {
    console.error('Quota check failed', error)
    return fail(503, 'unavailable', "The demo isn't available right now. Please try again later.")
  }
  if (!reservation.ok) return limitReached(reservation.reason, reservation.retryAt)

  try {
    const { result, reason, neurons } = await answerQuestion(servicesFrom(env), body.question)
    // An unknown cost is never settled, so it stays counted at the full reserved amount.
    if (neurons !== undefined) await guard.settle(reservation.id, neurons).catch(console.error)
    if (reason === 'invalid_reply') console.warn('Model reply was rejected')
    return Response.json(result)
  } catch (error) {
    return aiFailed(error)
  }
}

const servicesFrom = (env: Env): Services => ({
  runModel: env.AI.run.bind(env.AI) as Services['runModel'],
  search: (vector, options) => env.HANDBOOK.query(vector, options),
  clauses: clauseById,
})

async function readBody(request: Request): Promise<{ question: string; token: string } | null> {
  const size = Number(request.headers.get('Content-Length'))
  if (!size || size > MAX_BODY_BYTES) return null
  try {
    const { question, token } = await request.json<Record<string, unknown>>()
    if (typeof question !== 'string' || typeof token !== 'string' || !token) return null
    const trimmed = question.trim()
    return trimmed && trimmed.length <= MAX_QUESTION_LENGTH ? { question: trimmed, token } : null
  } catch {
    return null
  }
}

function limitReached(reason: RefusalReason, retryAt: number): Response {
  const messages: Record<RefusalReason, [AskErrorCode, string]> = {
    visitor_minute: ['too_fast', "You're asking quickly. Please wait a minute and try again."],
    visitor_day: ['visitor_limit', "You've reached today's question limit."],
    site_day: ['site_limit', 'This free demo has used its AI allowance for today.'],
    site_month: ['site_limit', 'This free demo has used its search allowance for this month.'],
  }
  const [code, message] = messages[reason]
  return fail(429, code, message, retryAt)
}

function aiFailed(error: unknown): Response {
  const text = String(error)
  console.error('AI call failed', text)
  // 3036: the account's free daily Neurons are gone, possibly used by another app.
  if (/\b3036\b|daily free allocation/i.test(text)) {
    return limitReached('site_day', new Date().setUTCHours(24, 0, 0, 0))
  }
  // 3040: Cloudflare has no spare capacity for this model right now.
  if (/\b3040\b|capacity/i.test(text)) return fail(503, 'busy', 'The AI service is busy. Please try again in a moment.')
  return fail(502, 'unavailable', 'Something went wrong while answering. Please try again.')
}

function fail(status: number, error: AskErrorCode, message: string, retryAt?: number): Response {
  const body: AskError = { error, message, ...(retryAt && { retryAt: new Date(retryAt).toISOString() }) }
  const headers = retryAt ? { 'Retry-After': String(Math.max(1, Math.ceil((retryAt - Date.now()) / 1000))) } : undefined
  return Response.json(body, { status, headers })
}
