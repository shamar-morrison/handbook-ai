import { env } from 'cloudflare:workers'
import { evictDurableObject } from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  RESERVED_NEURONS, SITE_NEURONS_PER_DAY, SITE_SEARCHES_PER_MONTH,
  VISITOR_QUESTIONS_PER_DAY, VISITOR_QUESTIONS_PER_MINUTE,
} from '../shared/limits.ts'
import { network, type QuotaGuard, type Reservation } from '../worker/quota.ts'

const quota = (env as unknown as { QUOTA: DurableObjectNamespace<QuotaGuard> }).QUOTA
const NOW = Date.UTC(2030, 0, 15, 12, 0, 0)
const MINUTE = 60_000
const DAY = 86_400_000

let guard: DurableObjectStub<QuotaGuard>
let count = 0
beforeEach(() => { guard = quota.getByName(`test-${count++}`) })

const idOf = (r: Reservation) => { if (!r.ok) throw new Error(r.reason); return r.id }
const visitor = (i: number) => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`

describe('site limit', () => {
  it('never lets simultaneous visitors past the daily cap', async () => {
    const attempts = Math.floor(SITE_NEURONS_PER_DAY / RESERVED_NEURONS) + 50
    const results = await Promise.all(Array.from({ length: attempts }, (_, i) => guard.reserve(visitor(i), NOW)))
    expect(results.filter((r) => r.ok)).toHaveLength(Math.floor(SITE_NEURONS_PER_DAY / RESERVED_NEURONS))
    expect(await guard.neuronsUsed(NOW)).toBeLessThanOrEqual(SITE_NEURONS_PER_DAY)
    expect(results.at(-1)).toMatchObject({ ok: false, reason: 'site_day', retryAt: Date.UTC(2030, 0, 16) })
  })

  it('replaces the reservation with the real cost', async () => {
    await guard.settle(idOf(await guard.reserve('1.1.1.1', NOW)), 5.6)
    expect(await guard.neuronsUsed(NOW)).toBeCloseTo(5.6)
  })

  it('counts the full reservation when the real cost is unknown or nonsense', async () => {
    const id = idOf(await guard.reserve('1.1.1.1', NOW))
    await guard.settle(id, Number.NaN)
    await guard.settle(id, -100)
    expect(await guard.neuronsUsed(NOW)).toBe(RESERVED_NEURONS)
  })

  it('only settles a reservation once', async () => {
    const id = idOf(await guard.reserve('1.1.1.1', NOW))
    await guard.settle(id, 5)
    await guard.settle(id, 0)
    expect(await guard.neuronsUsed(NOW)).toBeCloseTo(5)
  })

  it('remembers usage after the object restarts', async () => {
    await guard.reserve('1.1.1.1', NOW)
    await evictDurableObject(guard)
    expect(await guard.neuronsUsed(NOW)).toBe(RESERVED_NEURONS)
  })

  it('starts again the next day', async () => {
    await guard.reserve('1.1.1.1', NOW)
    expect(await guard.neuronsUsed(NOW + DAY)).toBe(0)
  })

  it('keeps a month of searches inside the Vectorize free allowance', () => {
    const [dimensions, clauses, freePerMonth] = [1024, 60, 30_000_000]
    expect((SITE_SEARCHES_PER_MONTH + clauses) * dimensions).toBeLessThan(freePerMonth)
  })
})

describe('visitor limits', () => {
  it('limits questions per minute, then allows more', async () => {
    for (let i = 0; i < VISITOR_QUESTIONS_PER_MINUTE; i++) expect((await guard.reserve('1.1.1.1', NOW)).ok).toBe(true)
    expect(await guard.reserve('1.1.1.1', NOW)).toMatchObject({ ok: false, reason: 'visitor_minute', retryAt: NOW + MINUTE })
    expect((await guard.reserve('2.2.2.2', NOW)).ok).toBe(true)
    expect((await guard.reserve('1.1.1.1', NOW + MINUTE)).ok).toBe(true)
  })

  it('limits questions per day', async () => {
    for (let i = 0; i < VISITOR_QUESTIONS_PER_DAY; i++) {
      expect((await guard.reserve('1.1.1.1', NOW + i * MINUTE)).ok).toBe(true)
    }
    const later = NOW + VISITOR_QUESTIONS_PER_DAY * MINUTE
    expect(await guard.reserve('1.1.1.1', later)).toMatchObject({ ok: false, reason: 'visitor_day' })
  })

  it('treats one IPv6 network as one visitor', () => {
    expect(network('2001:db8:1:2:aaaa::1')).toBe(network('2001:0db8:0001:0002:bbbb::2'))
    expect(network('2001:db8::1')).toBe('2001:db8:0:0')
    expect(network('2001:db8:1:3::1')).not.toBe(network('2001:db8:1:2::1'))
    expect(network('203.0.113.9')).toBe('203.0.113.9')
  })
})
