import { describe, expect, it } from 'vitest'
import { retryText } from '../shared/retry.ts'

describe('retryText', () => {
  const now = Date.parse('2026-12-23T15:00:00Z')
  const plain = (text: string) => text.replace(/\s/g, ' ')

  it('gives a time when the limit resets within a day', () => {
    expect(plain(retryText('2026-12-24T00:00:00Z', now, 'en-US', 'America/New_York'))).toBe('You can ask again at 7:00 PM your time.')
  })

  it('gives the date as well when the monthly limit is used up', () => {
    expect(plain(retryText('2027-01-01T00:00:00Z', now, 'en-US', 'America/New_York'))).toMatch(/^You can ask again on December 31(,| at) 7:00 PM your time\.$/)
  })
})
