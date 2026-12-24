export interface ModelAnswer {
  status: 'answered' | 'not_found'
  answer: string
  citations: string[]
}

/**
 * Checks a model reply before anything is shown to a visitor.
 * Returns null when the reply is malformed or cites a line the model wasn't given.
 */
export function parseAnswer(content: string, allowedIds: ReadonlySet<string>): ModelAnswer | null {
  let value: unknown
  try {
    value = JSON.parse(content)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { status, answer, citations } = value as Record<string, unknown>

  if (status === 'not_found') return { status, answer: '', citations: [] }
  if (status !== 'answered' || typeof answer !== 'string' || !answer.trim()) return null
  if (!Array.isArray(citations) || !citations.every((id) => typeof id === 'string')) return null

  // Models sometimes wrap an ID in brackets. The ID itself must still match exactly.
  const ids = [...new Set(citations.map((id: string) => id.replace(/^[\s[]+|[\s\]]+$/g, '')))]
  if (ids.length === 0 || !ids.every((id) => allowedIds.has(id))) return null
  return { status, answer: answer.trim(), citations: ids }
}
