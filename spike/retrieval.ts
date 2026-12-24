import { mkdirSync, writeFileSync } from 'node:fs'
import { loadHandbook } from '../scripts/load-handbook.ts'
import type { Clause } from '../shared/handbook.ts'
import { embedClauseText } from '../shared/prompt.ts'
import { runModel } from '../scripts/cf.ts'
import { tuningQuestions } from '../evals/tuning-questions.ts'

const clauses = loadHandbook()
const questions = tuningQuestions.map((t) => t.q)
const plain = clauses.map(embedClauseText)

// EmbeddingGemma 2 expects these exact task prefixes for search.
const gemmaQuery = (question: string) => `task: search result | query: ${question}`
const gemmaClause = (c: Clause) => `title: ${c.topic} > ${c.title} | text: ${c.lines.map((l) => l.text).join(' ')}`

type Gemma = { data: { embedding: number[] }[] }
type Qwen = { data: number[][] }

const embedders: Record<string, () => Promise<{ docs: number[][]; queries: number[][] }>> = {
  'embeddinggemma-2': async () => {
    const [d, q] = await Promise.all([
      runModel<Gemma>('@cf/google/embeddinggemma-2', { input: clauses.map(gemmaClause) }),
      runModel<Gemma>('@cf/google/embeddinggemma-2', { input: questions.map(gemmaQuery) }),
    ])
    return { docs: d.data.map((x) => x.embedding), queries: q.data.map((x) => x.embedding) }
  },
  'qwen3-embedding-0.6b': async () => {
    const [d, q] = await Promise.all([
      runModel<Qwen>('@cf/qwen/qwen3-embedding-0.6b', { documents: plain }),
      runModel<Qwen>('@cf/qwen/qwen3-embedding-0.6b', { queries: questions }),
    ])
    return { docs: d.data, queries: q.data }
  },
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0, na = 0, nb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2 }
  return dot / Math.sqrt(na * nb)
}

mkdirSync(new URL('./results/', import.meta.url), { recursive: true })

await Promise.all(Object.entries(embedders).map(async ([name, embed]) => {
  const { docs, queries } = await embed()
  const rows = tuningQuestions.map((t, i) => {
    const ranked = clauses
      .map((c, j) => ({ id: c.id, score: cosine(queries[i], docs[j]) }))
      .sort((a, b) => b.score - a.score)
    const rank = t.clause ? ranked.findIndex((r) => r.id === t.clause) + 1 : null
    return { q: t.q, rank, top: ranked.slice(0, 4) }
  })
  writeFileSync(new URL(`./results/retrieval-${name}.json`, import.meta.url), JSON.stringify(rows, null, 2))

  const answerable = rows.filter((r) => r.rank !== null)
  const out = [`\n## ${name} (${docs[0].length} dimensions)`]
  out.push(`first: ${answerable.filter((r) => r.rank === 1).length}/12, top 4: ${answerable.filter((r) => r.rank! <= 4).length}/12`)
  for (const r of rows) out.push(`${String(r.rank ?? '-').padStart(2)}  ${r.top[0].score.toFixed(3)}  ${r.top[0].id.padEnd(20)} ${r.q}`)
  console.log(out.join('\n'))
}))
