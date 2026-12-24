import { readdirSync, readFileSync } from 'node:fs'
import { assertUniqueIds, parseTopic, type Clause } from '../shared/handbook.ts'

const folder = new URL('../content/handbook/', import.meta.url)

export function loadHandbook(): Clause[] {
  const clauses = readdirSync(folder)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .flatMap((name) => parseTopic(readFileSync(new URL(name, folder), 'utf8')))
  assertUniqueIds(clauses)
  return clauses
}
