// Runs a question set through the live pipeline. Usage: node scripts/evaluate.ts tuning|test [runs]
// Only the test set is saved, to content/results.json, which the results page reads.
import { writeFileSync } from 'node:fs'
import { testQuestions } from '../evals/test-questions.ts'
import { tuningQuestions } from '../evals/tuning-questions.ts'
import type { EvalQuestion } from '../evals/types.ts'
import { answerQuestion, type Outcome } from '../shared/answer-question.ts'
import { pipelineHash } from '../shared/index-hash.ts'
import { EMBEDDING_MODEL, TEXT_MODEL } from '../shared/models.ts'
import { passed, summarise, type EvalReport, type EvalRow } from '../shared/report.ts'
import { pool } from './pool.ts'
import { services } from './services.ts'

const set = process.argv[2]
if (set !== 'tuning' && set !== 'test') throw new Error('Choose a question set: tuning or test')
const runs = Number(process.argv[3] ?? 3)
const questions = set === 'test' ? testQuestions : tuningQuestions

/** The CLI or the model can fail for a moment, which says nothing about answer quality. */
async function ask(question: string, attempts = 3): Promise<Outcome> {
  try {
    return await answerQuestion(services, question)
  } catch (error) {
    if (attempts <= 1) throw error
    console.warn(`Retrying "${question}"`)
    return ask(question, attempts - 1)
  }
}

function isPass(question: EvalQuestion, { result }: Outcome): boolean {
  if (result.status === 'not_found') return !question.clause || question.refusalOk === true
  return (
    question.clause !== undefined &&
    result.citations.some((id) => id.startsWith(`${question.clause}.`)) &&
    (question.must ?? []).every((pattern) => pattern.test(result.answer)) &&
    !(question.mustNot ?? []).some((pattern) => pattern.test(result.answer))
  )
}

const jobs = questions.flatMap((question) => Array.from({ length: runs }, () => question))
const outcomes = await pool(jobs, 10, ({ q }) => ask(q))

const rows = questions.map((question, i): EvalRow => {
  const mine = outcomes.slice(i * runs, (i + 1) * runs)
  const { q, type, expected, clause } = question
  return {
    q, type, expected, clause,
    rank: clause ? mine[0].matches.findIndex((match) => match.id === clause) + 1 : undefined,
    replies: mine.map((outcome) => ({
      pass: isPass(question, outcome),
      answer: outcome.result.answer,
      citations: outcome.result.status === 'answered' ? outcome.result.citations : [],
    })),
  }
})

const neurons = outcomes.reduce((total, outcome) => total + (outcome.neurons ?? Number.NaN), 0)
if (set === 'test') {
  const report: EvalReport = {
    ranAt: new Date().toISOString(),
    pipeline: await pipelineHash([...services.clauses.values()]),
    models: { embedding: EMBEDDING_MODEL, text: TEXT_MODEL },
    neuronsPerQuestion: Math.round((neurons / outcomes.length) * 10) / 10,
    rows,
  }
  writeFileSync(new URL('../content/results.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
}

console.log(`${set}: ${questions.length} questions, ${runs} runs each, ${neurons.toFixed(0)} Neurons`)
console.log(JSON.stringify(summarise(rows)))
for (const row of rows.filter((r) => !passed(r))) {
  console.log(`\nFAILED ${row.replies.filter((r) => !r.pass).length}/${runs}: ${row.q}\n  wanted: ${row.expected} (clause rank ${row.rank ?? '-'})`)
  for (const reply of row.replies) console.log(`  ${reply.pass ? 'pass' : 'fail'}: ${reply.answer} [${reply.citations.join(', ')}]`)
}
