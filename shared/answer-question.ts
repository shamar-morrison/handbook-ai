import { parseAnswer } from './answer.ts'
import type { AskResult } from './api.ts'
import type { Clause } from './handbook.ts'
import { CLAUSES_PER_QUESTION, MAX_ANSWER_TOKENS, MIN_SCORE } from './limits.ts'
import { EMBEDDING_MODEL, TEXT_MODEL } from './models.ts'
import { answerSchema, REFUSAL_TEXT, SYSTEM_PROMPT, userPrompt } from './prompt.ts'

export interface Outcome {
  result: AskResult
  /** Why the handbook wasn't used to answer, for logs and tests. */
  reason?: 'weak_match' | 'model_refused' | 'invalid_reply'
  matches: { id: string; score: number }[]
  /** Real cost, or undefined if any call didn't report it. */
  neurons?: number
}

/** What the pipeline needs. The Worker passes its bindings, and the test script passes the CLI. */
export interface Services {
  runModel(model: string, input: object): Promise<unknown>
  search(vector: number[], options: { topK: number; returnValues: boolean }): Promise<{ matches: { id: string; score: number }[] }>
  clauses: ReadonlyMap<string, Clause>
}

type Usage = { usage?: { neurons?: number } }
type Embedding = Usage & { data: number[][] }
type Completion = Usage & { choices: { message: { content: string | null } }[] }

export async function answerQuestion(services: Services, question: string): Promise<Outcome> {
  const embedding = (await services.runModel(EMBEDDING_MODEL, { queries: [question] })) as Embedding
  // returnValues makes Vectorize score exactly instead of approximately.
  const found = await services.search(embedding.data[0], { topK: CLAUSES_PER_QUESTION, returnValues: true })
  const matches = found.matches.map(({ id, score }) => ({ id, score }))
  const context = matches.map((match) => services.clauses.get(match.id)).filter((c): c is Clause => c !== undefined)

  if (context.length === 0 || matches[0].score < MIN_SCORE) {
    return { result: refusal, reason: 'weak_match', matches, neurons: embedding.usage?.neurons }
  }

  const completion = (await services.runModel(TEXT_MODEL, {
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt(question, context) },
    ],
    temperature: 0,
    max_completion_tokens: MAX_ANSWER_TOKENS,
    // Thinking is on by default and would add hundreds of paid-for output tokens.
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: 'json_schema', json_schema: { name: 'answer', schema: answerSchema } },
  })) as Completion

  const neurons = sum(embedding.usage?.neurons, completion.usage?.neurons)
  const allowed = new Set(context.flatMap((clause) => clause.lines.map((line) => line.id)))
  const reply = parseAnswer(completion.choices[0]?.message.content ?? '', allowed)

  if (!reply) return { result: refusal, reason: 'invalid_reply', matches, neurons }
  if (reply.status === 'not_found') return { result: refusal, reason: 'model_refused', matches, neurons }
  return { result: { status: 'answered', answer: reply.answer, citations: reply.citations }, matches, neurons }
}

const refusal: AskResult = { status: 'not_found', answer: REFUSAL_TEXT }

const sum = (a?: number, b?: number) => (a === undefined || b === undefined ? undefined : a + b)
