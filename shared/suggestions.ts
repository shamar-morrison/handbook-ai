/** Shown on the page. Their answers are saved by `pnpm save-answers`, so they never use quota. */
export const suggestions = [
  "A customer's kettle broke after four months. Can they get a refund?",
  'How much notice do I give for a two-week holiday?',
  "What should I do if I'm too ill to work?",
  'When does the shop close on Thursdays?',
  'Do staff get a company pension?',
]

export interface SavedAnswers {
  pipeline: string
  answers: Record<string, import('./api.ts').AskResult>
}
