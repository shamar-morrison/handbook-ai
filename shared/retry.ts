const DAY = 24 * 60 * 60 * 1000

/** Limits reset at midnight UTC, so say when that is for the visitor. */
export function retryText(retryAt: string, now = Date.now(), locale?: string, timeZone?: string): string {
  const time = new Date(retryAt)
  const text = time.getTime() - now <= DAY
    ? `at ${time.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', timeZone })}`
    : `on ${time.toLocaleString(locale, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone })}`
  return `You can ask again ${text} your time.`
}
