import { describe, expect, it } from 'vitest'
import indexed from '../content/index.json'
import results from '../content/results.json'
import saved from '../content/saved-answers.json'
import { parseAnswer } from '../shared/answer.ts'
import { parseTopic } from '../shared/handbook.ts'
import { indexHash, pipelineHash } from '../shared/index-hash.ts'
import { CLAUSES_PER_QUESTION, MAX_ANSWER_TOKENS, MAX_QUESTION_LENGTH, RESERVED_NEURONS } from '../shared/limits.ts'
import { NEURONS_PER_MILLION } from '../shared/models.ts'
import { SYSTEM_PROMPT, userPrompt } from '../shared/prompt.ts'
import { summarise } from '../shared/report.ts'
import { suggestions } from '../shared/suggestions.ts'
import { clauses } from '../shared/handbook-content.ts'

describe('handbook', () => {
  it('gives every sentence and table row its own ID', () => {
    const [clause] = parseTopic('# Hours\n\n## Shop {#shop}\nOpen daily.\n\n| Day | Opens |\n| --- | --- |\n| Monday | 9 |\n')
    expect(clause.lines.map((l) => [l.id, l.text])).toEqual([['shop.1', 'Open daily.'], ['shop.2', 'Day: Monday; Opens: 9']])
  })

  it('rejects a clause without an ID', () => {
    expect(() => parseTopic('# Hours\n## Shop\nOpen daily.')).toThrow('no {#id}')
  })

  it('matches the search index. If this fails, run `pnpm ingest`', async () => {
    expect(indexed.hash).toBe(await indexHash(clauses))
  })
})

describe('reserved cost', () => {
  it('covers the most expensive possible question', () => {
    const longest = [...clauses]
      .sort((a, b) => userPrompt('', [b]).length - userPrompt('', [a]).length)
      .slice(0, CLAUSES_PER_QUESTION)
    // Three characters a token overestimates English. A question could be any script, so allow three tokens a character.
    const handbookTokens = (SYSTEM_PROMPT.length + userPrompt('', longest).length) / 3
    const questionTokens = MAX_QUESTION_LENGTH * 3
    const cost =
      (questionTokens * NEURONS_PER_MILLION.embedding +
        (handbookTokens + questionTokens) * NEURONS_PER_MILLION.textIn +
        MAX_ANSWER_TOKENS * NEURONS_PER_MILLION.textOut) / 1_000_000
    expect(cost).toBeLessThan(RESERVED_NEURONS)
  })
})

describe('parseAnswer', () => {
  const allowed = new Set(['a.1', 'a.2'])
  const parse = (value: unknown) => parseAnswer(JSON.stringify(value), allowed)

  it('accepts exact IDs, removing brackets and repeats', () => {
    expect(parse({ status: 'answered', answer: ' Yes. ', citations: ['[a.1]', 'a.1', 'a.2'] }))
      .toEqual({ status: 'answered', answer: 'Yes.', citations: ['a.1', 'a.2'] })
  })

  it.each([
    ['an unknown ID', { status: 'answered', answer: 'Yes.', citations: ['a.1', 'b.1'] }],
    ['no citations', { status: 'answered', answer: 'Yes.', citations: [] }],
    ['an empty answer', { status: 'answered', answer: ' ', citations: ['a.1'] }],
    ['an unknown status', { status: 'maybe', answer: 'Yes.', citations: ['a.1'] }],
    ['a list', []],
  ])('rejects %s', (_, value) => expect(parse(value)).toBeNull())

  it('rejects text that is not JSON', () => expect(parseAnswer('Sure! {', allowed)).toBeNull())
})

describe('published content', () => {
  it('is current. If this fails, run `pnpm save-answers` and `pnpm evaluate`', async () => {
    const current = await pipelineHash(clauses)
    expect(saved.pipeline).toBe(current)
    expect(results.pipeline).toBe(current)
  })

  it('has a saved answer for every suggested question', () => {
    expect(Object.keys(saved.answers)).toEqual(suggestions)
  })

  it('only counts a question as passed when every run passed', () => {
    const row = { q: '', type: 'answerable', expected: '', clause: 'a', rank: 1 } as const
    const reply = (pass: boolean) => ({ pass, answer: '', citations: [] })
    const rows = [{ ...row, replies: [reply(true), reply(true)] }, { ...row, rank: 0, replies: [reply(true), reply(false)] }]
    expect(summarise(rows)).toMatchObject({ retrieval: { passed: 1, total: 2 }, answers: { passed: 1, total: 2 }, changed: 1 })
  })
})
