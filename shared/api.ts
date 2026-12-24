export type AskResult =
  | { status: 'answered'; answer: string; citations: string[] }
  | { status: 'not_found'; answer: string }

export type AskErrorCode =
  | 'bad_request'
  | 'check_failed'
  | 'too_fast'
  | 'visitor_limit'
  | 'site_limit'
  | 'busy'
  | 'unavailable'

export interface AskError {
  error: AskErrorCode
  message: string
  /** ISO time when asking again will work, if known. */
  retryAt?: string
}
