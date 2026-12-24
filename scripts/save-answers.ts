// Answers the suggested questions once and saves them, so they work even when quota runs out.
import { writeFileSync } from 'node:fs'
import { answerQuestion } from '../shared/answer-question.ts'
import { pipelineHash } from '../shared/index-hash.ts'
import { suggestions, type SavedAnswers } from '../shared/suggestions.ts'
import { services } from './services.ts'

const outcomes = await Promise.all(suggestions.map((question) => answerQuestion(services, question)))
const saved: SavedAnswers = {
  pipeline: await pipelineHash([...services.clauses.values()]),
  answers: Object.fromEntries(suggestions.map((question, i) => [question, outcomes[i].result])),
}
writeFileSync(new URL('../content/saved-answers.json', import.meta.url), JSON.stringify(saved, null, 2) + '\n')
for (const [question, result] of Object.entries(saved.answers)) console.log(`${question}\n  ${result.answer}`)
