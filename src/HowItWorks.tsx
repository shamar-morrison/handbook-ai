import { useEffect } from 'react'
import { clauses } from '../shared/handbook-content.ts'
import { CLAUSES_PER_QUESTION, SITE_NEURONS_PER_DAY, VISITOR_QUESTIONS_PER_DAY } from '../shared/limits.ts'
import { EMBEDDING_MODEL, TEXT_MODEL } from '../shared/models.ts'

const shortName = (model: string) => model.split('/').at(-1)

export function HowItWorks() {
  // The browser looks for a link's target before React has drawn it, so scroll there once it exists.
  useEffect(() => {
    if (location.hash === '#how-this-works') document.getElementById('how-this-works')?.scrollIntoView()
  }, [])

  return (
    <section id="how-this-works" className="how">
      <h2>How this works</h2>
      <dl>
        <div>
          <dt>Check the visitor</dt>
          <dd>
            Cloudflare Turnstile checks that a person is asking. A counter then sets aside enough of the day's free
            allowance to cover the question, before any AI runs.
          </dd>
        </div>
        <div>
          <dt>Find the clauses</dt>
          <dd>
            The handbook is split into {clauses.length} clauses. <code>{shortName(EMBEDDING_MODEL)}</code> turns the question
            into numbers that capture its meaning, and Vectorize finds the {CLAUSES_PER_QUESTION} closest clauses. If nothing
            is close enough, the app says the handbook doesn't cover it and stops there.
          </dd>
        </div>
        <div>
          <dt>Write the answer</dt>
          <dd>
            <code>{shortName(TEXT_MODEL)}</code> sees only those {CLAUSES_PER_QUESTION} clauses. Every line has an ID, and the
            model has to return a short answer with the IDs of the lines it used.
          </dd>
        </div>
        <div>
          <dt>Check the sources</dt>
          <dd>
            Replies that cite nothing, or cite a line the model wasn't shown, are thrown away. The rest are highlighted in the
            handbook. This proves the lines are real, not that the answer is right.
            The <a href="/results">test results</a> show how often it is.
          </dd>
        </div>
        <div>
          <dt>Stay free</dt>
          <dd>
            The app stops itself at {SITE_NEURONS_PER_DAY.toLocaleString('en')} Neurons a day, well inside Cloudflare's free
            10,000. Each visitor gets {VISITOR_QUESTIONS_PER_DAY} questions a day. They're counted with a scrambled copy of the
            visitor's IP address, which is deleted after midnight UTC. The suggested questions use saved answers, so they
            cost nothing and always work.
          </dd>
        </div>
        <div>
          <dt>Built with</dt>
          <dd>
            React, TypeScript and Vite, on a single Cloudflare Worker with Workers AI, Vectorize, Durable Objects and Turnstile.
          </dd>
        </div>
      </dl>
    </section>
  )
}
