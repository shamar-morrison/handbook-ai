import { assertUniqueIds, parseTopic, type Clause } from './handbook.ts'

// Bundled by Vite, so the page and the Worker always show and quote the same text.
const files = import.meta.glob<string>('../content/handbook/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export const clauses: Clause[] = Object.keys(files).sort().flatMap((path) => parseTopic(files[path]))
assertUniqueIds(clauses)

export const clauseById = new Map(clauses.map((clause) => [clause.id, clause]))
