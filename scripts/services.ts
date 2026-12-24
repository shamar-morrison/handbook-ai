import type { Services } from '../shared/answer-question.ts'
import { INDEX_NAME } from '../shared/models.ts'
import { cf, runModel } from './cf.ts'
import { loadHandbook } from './load-handbook.ts'

/** The live pipeline's models and search index, reached through the signed-in CLI. */
export const services: Services = {
  runModel,
  search: (vector, options) =>
    cf('vectorize', 'vectors', 'query', INDEX_NAME, '--body', JSON.stringify({ vector, ...options })),
  clauses: new Map(loadHandbook().map((clause) => [clause.id, clause])),
}
