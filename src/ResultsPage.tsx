import { CaretDownIcon } from '@phosphor-icons/react'
import report from '../content/results.json'
import review from '../content/review.json'
import { clauseById } from '../shared/handbook-content.ts'
import { CLAUSES_PER_QUESTION } from '../shared/limits.ts'
import { passed, summarise, type EvalReport, type EvalRow } from '../shared/report.ts'
import { Cover, Layout } from './Layout.tsx'

const { ranAt, models, neuronsPerQuestion, rows } = report as EvalReport
const summary = summarise(rows)
const runs = rows[0].replies.length
const failures = rows.filter((row) => !passed(row))
const notes: Record<string, string | undefined> = review.notes
const date = new Date(ranAt).toLocaleDateString('en-GB', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

export default function ResultsPage() {
  return (
    <Layout>
      <Cover title={
        <><span>{rows.length - failures.length} <em>of</em> {rows.length}</span> test questions passed</>
      }>
        Each question was asked {runs} times on {date}. All {runs} replies had to pass.
      </Cover>
      <div className="report">
        <div className="scores">
          <Score title="Answered correctly" type="answerable" {...summary.answers} />
          <Score title="Refused when the handbook has no answer" type="unanswerable" {...summary.refusals} />
          <Score title="Handled trick questions" type="trick" {...summary.tricks} />
          <Score title="Found the right clause" type="retrieval" {...summary.retrieval} />
        </div>

        {failures.length > 0 && (
          <section className="failures">
            <h2>What failed</h2>
            {failures.map((row, i) => (
              <div key={row.q} id={`failure-${i}`} tabIndex={-1}>
                <h3>{row.q}</h3>
                <Replies row={row} />
              </div>
            ))}
          </section>
        )}

        <section>
          <h2>How it was tested</h2>
          <p>
            A separate set of 20 questions was used for tuning and isn't counted here.
            An automatic check looks for key facts in each reply and checks the cited clause.
            {review.handChecked && ' The replies were then checked by hand.'}
          </p>
          <p>
            The search uses <code>{models.embedding}</code> and the answers come from <code>{models.text}</code>.
            Each answer costs about {neuronsPerQuestion} Neurons, Cloudflare's unit of AI usage.
          </p>
        </section>
      </div>
    </Layout>
  )
}

interface ScoreProps {
  title: string
  type: EvalRow['type'] | 'retrieval'
  passed: number
  total: number
}

function Score({ title, type, passed: count, total }: ScoreProps) {
  const retrieval = type === 'retrieval'
  const questions = rows.filter((row) => retrieval ? row.clause : row.type === type)
  return (
    <details className="score">
      <summary>
        {title}
        <span className="count">{count} of {total}</span>
        <CaretDownIcon aria-hidden />
      </summary>
      {retrieval && <p>The correct clause had to appear in the first {CLAUSES_PER_QUESTION} search results.</p>}
      {questions.map((row) => (
        <details key={row.q} className="question">
          <summary>
            <CaretDownIcon aria-hidden />
            {row.q}
            {retrieval && !row.rank && <strong>Missed</strong>}
            {!retrieval && !passed(row) && <strong>Failed</strong>}
          </summary>
          {retrieval && (
            <p>{clauseById.get(row.clause!)!.title} {row.rank ? `ranked ${row.rank}.` : 'was missing.'}</p>
          )}
          {passed(row)
            ? <Replies row={row} />
            : <a href={`#failure-${failures.indexOf(row)}`}>See the failed replies</a>}
        </details>
      ))}
    </details>
  )
}

function Replies({ row }: { row: EvalRow }) {
  const answers = [...new Set(row.replies.map((reply) => reply.answer))]
  return (
    <dl>
      <div><dt>Expected</dt><dd>{row.expected}</dd></div>
      {answers.map((answer) => {
        const same = row.replies.filter((reply) => reply.answer === answer)
        return (
          <div key={answer}>
            <dt>
              Reply{answers.length > 1 && `, ${same.length} of ${runs} times`}
              {same.some((reply) => !reply.pass) && <strong>, failed</strong>}
            </dt>
            <dd>{answer}</dd>
          </div>
        )
      })}
      {notes[row.q] && <div><dt>Why it failed</dt><dd>{notes[row.q]}</dd></div>}
    </dl>
  )
}
