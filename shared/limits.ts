// Every number that keeps this app inside Cloudflare's free allowances.
// The account gets 10,000 Neurons a day, shared with every other app on it.

/** The most this app may spend per UTC day. */
export const SITE_NEURONS_PER_DAY = 4_000

/**
 * Held back before each AI call, then corrected to the real cost.
 * This must stay above the most expensive possible question (see test/handbook.test.ts).
 */
export const RESERVED_NEURONS = 30

/** Vectorize allows about 29,000 searches a month at 1,024 dimensions. */
export const SITE_SEARCHES_PER_MONTH = 25_000

export const VISITOR_QUESTIONS_PER_MINUTE = 4
export const VISITOR_QUESTIONS_PER_DAY = 15

export const MAX_QUESTION_LENGTH = 300
export const MAX_ANSWER_TOKENS = 300
export const CLAUSES_PER_QUESTION = 4

/** Below this similarity the question is off-topic, so the text model isn't called. */
export const MIN_SCORE = 0.4
