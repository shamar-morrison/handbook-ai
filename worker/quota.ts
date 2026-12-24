import { DurableObject } from 'cloudflare:workers'
import {
  RESERVED_NEURONS,
  SITE_NEURONS_PER_DAY,
  SITE_SEARCHES_PER_MONTH,
  VISITOR_QUESTIONS_PER_DAY,
  VISITOR_QUESTIONS_PER_MINUTE,
} from '../shared/limits.ts'

export type RefusalReason = 'visitor_minute' | 'visitor_day' | 'site_day' | 'site_month'

export type Reservation =
  | { ok: true; id: string }
  | { ok: false; reason: RefusalReason; retryAt: number }

const MINUTE = 60_000
const DAY = 86_400_000

const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10)
const nextDay = (now: number) => (Math.floor(now / DAY) + 1) * DAY
const nextMonth = (now: number) => {
  const date = new Date(now)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
}

/**
 * The app's hard stop. One instance counts all usage, so simultaneous visitors
 * can't slip past a limit. Cost is reserved before an AI call and corrected after
 * it. A reservation that's never settled stays counted in full.
 */
export class QuotaGuard extends DurableObject {
  private sql: SqlStorage

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS usage (period TEXT PRIMARY KEY, amount REAL NOT NULL);
      CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY, day TEXT NOT NULL, neurons REAL NOT NULL);
      CREATE TABLE IF NOT EXISTS visitors (
        day TEXT NOT NULL, visitor TEXT NOT NULL, total INTEGER NOT NULL,
        minute INTEGER NOT NULL, in_minute INTEGER NOT NULL,
        PRIMARY KEY (day, visitor)
      );
      CREATE TABLE IF NOT EXISTS salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
    `)
  }

  async reserve(ip: string, now = Date.now()): Promise<Reservation> {
    const day = dayOf(now)
    const month = day.slice(0, 7)
    const minute = Math.floor(now / MINUTE)
    const visitor = await this.visitorKey(ip, day)
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(nextDay(now))

    // Nothing below awaits, so the checks and the writes happen as one step.
    const seen = this.sql
      .exec<{ total: number; minute: number; in_minute: number }>(
        'SELECT total, minute, in_minute FROM visitors WHERE day = ? AND visitor = ?', day, visitor)
      .toArray()[0]
    const total = seen?.total ?? 0
    const inMinute = seen?.minute === minute ? seen.in_minute : 0

    if (total >= VISITOR_QUESTIONS_PER_DAY) return { ok: false, reason: 'visitor_day', retryAt: nextDay(now) }
    if (inMinute >= VISITOR_QUESTIONS_PER_MINUTE) {
      return { ok: false, reason: 'visitor_minute', retryAt: (minute + 1) * MINUTE }
    }
    if (this.used(day) + RESERVED_NEURONS > SITE_NEURONS_PER_DAY) {
      return { ok: false, reason: 'site_day', retryAt: nextDay(now) }
    }
    if (this.used(month) + 1 > SITE_SEARCHES_PER_MONTH) {
      return { ok: false, reason: 'site_month', retryAt: nextMonth(now) }
    }

    const id = crypto.randomUUID()
    this.add(day, RESERVED_NEURONS)
    this.add(month, 1)
    this.sql.exec('INSERT INTO reservations VALUES (?, ?, ?)', id, day, RESERVED_NEURONS)
    this.sql.exec(
      `INSERT INTO visitors VALUES (?1, ?2, 1, ?3, 1)
       ON CONFLICT (day, visitor) DO UPDATE SET total = ?4, minute = ?3, in_minute = ?5`,
      day, visitor, minute, total + 1, inMinute + 1)
    return { ok: true, id }
  }

  /** Replaces a reservation with the real cost. Ignores costs that make no sense. */
  settle(id: string, neurons: number) {
    if (!Number.isFinite(neurons) || neurons < 0) return
    const held = this.sql
      .exec<{ day: string; neurons: number }>('DELETE FROM reservations WHERE id = ? RETURNING day, neurons', id)
      .toArray()[0]
    if (held) this.add(held.day, neurons - held.neurons)
  }

  /** Neurons spent or held on the given day. */
  neuronsUsed(now = Date.now()): number {
    return this.used(dayOf(now))
  }

  /** Clears yesterday's visitor records soon after midnight UTC. */
  async alarm() {
    const today = dayOf(Date.now())
    this.sql.exec('DELETE FROM visitors WHERE day < ?', today)
    this.sql.exec('DELETE FROM salts WHERE day < ?', today)
    this.sql.exec('DELETE FROM reservations WHERE day < ?', today)
    this.sql.exec('DELETE FROM usage WHERE period < ?', today.slice(0, 7))
  }

  private used(period: string): number {
    return this.sql.exec<{ amount: number }>('SELECT amount FROM usage WHERE period = ?', period).toArray()[0]?.amount ?? 0
  }

  private add(period: string, amount: number) {
    this.sql.exec(
      'INSERT INTO usage VALUES (?1, ?2) ON CONFLICT (period) DO UPDATE SET amount = amount + ?2', period, amount)
  }

  /** IP addresses are never stored, only a hash with a random salt that changes daily. */
  private async visitorKey(ip: string, day: string): Promise<string> {
    this.sql.exec('INSERT OR IGNORE INTO salts VALUES (?, ?)', day, crypto.randomUUID())
    const { salt } = this.sql.exec<{ salt: string }>('SELECT salt FROM salts WHERE day = ?', day).one()
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${network(ip)}`))
    return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
  }
}

/** One IPv6 household usually controls a whole /64, so count that as one visitor. */
export function network(ip: string): string {
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups = tail === undefined
    ? left
    : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '').toLowerCase()).join(':')
}
