import type { Clause } from './handbook.ts'
import { CLAUSES_PER_QUESTION, MAX_ANSWER_TOKENS, MIN_SCORE } from './limits.ts'
import { EMBEDDING_MODEL, TEXT_MODEL } from './models.ts'
import { embedClauseText, SYSTEM_PROMPT } from './prompt.ts'

async function sha256(value: unknown): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)))
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Changes whenever the search index would need rebuilding. */
export const indexHash = (clauses: Clause[]) =>
  sha256([EMBEDDING_MODEL, clauses.map((c) => [c.id, embedClauseText(c)])])

/** Changes whenever saved answers or published test results would be out of date. */
export const pipelineHash = async (clauses: Clause[]) =>
  sha256([await indexHash(clauses), TEXT_MODEL, SYSTEM_PROMPT, MIN_SCORE, CLAUSES_PER_QUESTION, MAX_ANSWER_TOKENS])
