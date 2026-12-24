import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AskError, AskResult } from '../shared/api.ts'
import { MAX_QUESTION_LENGTH, RESERVED_NEURONS, VISITOR_QUESTIONS_PER_MINUTE } from '../shared/limits.ts'
import { TEXT_MODEL } from '../shared/models.ts'
import { REFUSAL_TEXT } from '../shared/prompt.ts'
import { handleAsk } from '../worker/ask.ts'
import type { QuotaGuard } from '../worker/quota.ts'

const quota = (env as unknown as { QUOTA: DurableObjectNamespace<QuotaGuard> }).QUOTA
const good = { status: 'answered', answer: 'Thursday closing time is 8:00 pm.', citations: ['hours-shop.3'] }

let test = 0
let namespace: DurableObjectNamespace<QuotaGuard>
let human: { success: boolean; hostname: string; action: string }
let reply: unknown
let score: number
let aiError: Error | undefined
const ai = vi.fn(async (model: string) => {
  if (aiError) throw aiError
  if (model !== TEXT_MODEL) return { data: [[0.1]], usage: { neurons: 0.02 } }
  return { choices: [{ message: { content: JSON.stringify(reply) } }], usage: { neurons: 5.6 } }
})

beforeEach(() => {
  const name = `ask-${test++}`
  namespace = { getByName: () => quota.getByName(name) } as unknown as DurableObjectNamespace<QuotaGuard>
  human = { success: true, hostname: 'demo.example', action: 'ask' }
  reply = good
  score = 0.6
  aiError = undefined
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(human))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => { vi.restoreAllMocks(); ai.mockClear() })

async function ask(body: unknown = { question: 'How late are you open on Thursdays?', token: 't' }, secret = 'real-secret') {
  const text = JSON.stringify(body)
  const request = new Request('https://demo.example/api/ask', {
    method: 'POST', body: text,
    headers: { 'Content-Length': String(text.length), 'CF-Connecting-IP': '1.1.1.1' },
  })
  const bindings = {
    AI: { run: ai },
    HANDBOOK: { query: async () => ({ count: 1, matches: [{ id: 'hours-shop', score }] }) },
    TURNSTILE_SECRET_KEY: secret,
  } as unknown as Env
  const response = await handleAsk(request, bindings, namespace)
  return { status: response.status, body: await response.json<AskResult & AskError>(), headers: response.headers }
}
const used = () => namespace.getByName('site').neuronsUsed()

describe('answering', () => {
  it('returns the answer with its citations and records the real cost', async () => {
    expect(await ask()).toMatchObject({ status: 200, body: good })
    expect(await used()).toBeCloseTo(5.62)
  })

  it('refuses when the model finds no answer', async () => {
    reply = { status: 'not_found', answer: '', citations: [] }
    expect((await ask()).body).toEqual({ status: 'not_found', answer: REFUSAL_TEXT })
  })

  it('refuses when the model cites a line it was not given', async () => {
    reply = { ...good, citations: ['returns-sale.1'] }
    expect((await ask()).body.status).toBe('not_found')
  })

  it('refuses when the model cites nothing', async () => {
    reply = { ...good, citations: [] }
    expect((await ask()).body.status).toBe('not_found')
  })

  it('skips the text model when nothing in the handbook is close', async () => {
    score = 0.2
    expect((await ask()).body.status).toBe('not_found')
    expect(ai).toHaveBeenCalledTimes(1)
  })
})

describe('no AI call is made', () => {
  afterEach(() => expect(ai).not.toHaveBeenCalled())

  it.each([
    ['empty', { question: '  ', token: 't' }],
    ['too long', { question: 'a'.repeat(MAX_QUESTION_LENGTH + 1), token: 't' }],
    ['missing a token', { question: 'Hello?' }],
    ['the wrong type', { question: 5, token: 't' }],
  ])('when the question is %s', async (_, body) => {
    expect((await ask(body)).status).toBe(400)
  })

  it('when Turnstile rejects the visitor', async () => {
    human.success = false
    expect(await ask()).toMatchObject({ status: 403, body: { error: 'check_failed' } })
    expect(await used()).toBe(0)
  })

  it('when the token came from another site', async () => {
    human.hostname = 'elsewhere.example'
    expect((await ask()).status).toBe(403)
  })

  it('when the token was issued for something else', async () => {
    human.action = 'login'
    expect((await ask()).status).toBe(403)
  })

  it('when a Turnstile test key is used outside local development', async () => {
    expect((await ask(undefined, '1x0000000000000000000000000000000AA')).status).toBe(403)
  })

  it('when the counter is unavailable', async () => {
    namespace = { getByName: () => ({ reserve: async () => { throw new Error('down') } }) } as unknown as typeof namespace
    expect(await ask()).toMatchObject({ status: 503, body: { error: 'unavailable' } })
  })
})

describe('limits and failures', () => {
  it('tells a fast visitor when to try again', async () => {
    vi.useFakeTimers({ now: Date.UTC(2030, 0, 1, 12, 0, 0), toFake: ['Date'] })
    for (let i = 0; i < VISITOR_QUESTIONS_PER_MINUTE; i++) expect((await ask()).status).toBe(200)
    const { status, body, headers } = await ask()
    vi.useRealTimers()
    expect({ status, error: body.error }).toEqual({ status: 429, error: 'too_fast' })
    expect(body.retryAt).toBe('2030-01-01T12:01:00.000Z')
    expect(headers.get('Retry-After')).toBe('60')
  })

  it.each([
    ['3036: You have used up your daily free allocation of 10,000 neurons', 429, 'site_limit'],
    ['3040: Capacity temporarily exceeded, please try again.', 503, 'busy'],
    ['5028: model was deprecated', 502, 'unavailable'],
  ])('explains AI error %s', async (message, status, error) => {
    aiError = new Error(message)
    expect(await ask()).toMatchObject({ status, body: { error } })
    expect(await used()).toBe(RESERVED_NEURONS)
  })
})
