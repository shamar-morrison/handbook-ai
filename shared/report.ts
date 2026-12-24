export interface EvalReply {
  pass: boolean
  answer: string
  /** Empty when the app refused. */
  citations: string[]
}

export interface EvalRow {
  q: string
  type: 'answerable' | 'unanswerable' | 'trick'
  expected: string
  clause?: string
  /** Where the right clause came in the search results. 0 means it wasn't found. */
  rank?: number
  replies: EvalReply[]
}

export interface EvalReport {
  ranAt: string
  pipeline: string
  models: { embedding: string; text: string }
  neuronsPerQuestion: number
  rows: EvalRow[]
}

/** A question only passes if every run passed. */
export const passed = (row: EvalRow) => row.replies.every((reply) => reply.pass)
export const changedBetweenRuns = (row: EvalRow) => new Set(row.replies.map((reply) => reply.pass)).size > 1

export function summarise(rows: EvalRow[]) {
  const score = (of: EvalRow[], ok: (row: EvalRow) => boolean) => ({ passed: of.filter(ok).length, total: of.length })
  const ofType = (type: EvalRow['type']) => rows.filter((row) => row.type === type)
  return {
    retrieval: score(rows.filter((row) => row.clause), (row) => (row.rank ?? 0) > 0),
    answers: score(ofType('answerable'), passed),
    refusals: score(ofType('unanswerable'), passed),
    tricks: score(ofType('trick'), passed),
    changed: rows.filter(changedBetweenRuns).length,
  }
}
