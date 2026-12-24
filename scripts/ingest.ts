// Embeds every clause and loads it into the Vectorize index. Safe to run again.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { indexHash } from '../shared/index-hash.ts'
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, INDEX_NAME } from '../shared/models.ts'
import { embedClauseText } from '../shared/prompt.ts'
import { cf, runModel } from './cf.ts'
import { loadHandbook } from './load-handbook.ts'

const clauses = loadHandbook()
const { data } = await runModel<{ data: number[][] }>(EMBEDDING_MODEL, { documents: clauses.map(embedClauseText) })
if (data.length !== clauses.length || data.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)) {
  throw new Error(`Expected ${clauses.length} vectors of ${EMBEDDING_DIMENSIONS} dimensions`)
}

let mutationId = ''
const folder = mkdtempSync(join(tmpdir(), 'handbook-ingest-'))
try {
  const file = join(folder, 'vectors.ndjson')
  writeFileSync(file, clauses.map((clause, i) => JSON.stringify({ id: clause.id, values: data[i] })).join('\n'))
  ;({ mutationId } = await cf<{ mutationId: string }>('vectorize', 'vectors', 'upsert', INDEX_NAME, '--file', file))
} finally {
  rmSync(folder, { recursive: true })
}

// Vectorize applies uploads in the background, so wait for this one. Its list of
// vectors can lag behind for a few minutes, so that isn't a reliable sign.
let info = { vectorCount: 0, processedUpToMutation: '' }
for (let attempt = 0; attempt < 15 && info.processedUpToMutation !== mutationId; attempt++) {
  if (attempt > 0) await sleep(3_000)
  info = await cf('vectorize', 'info', INDEX_NAME)
}
if (info.processedUpToMutation !== mutationId) {
  console.log('Uploaded, but Cloudflare is still applying it. Searches may use the old text for a few minutes.')
} else if (info.vectorCount > clauses.length) {
  console.log(`The index holds ${info.vectorCount - clauses.length} clauses that are no longer in the handbook. Delete them.`)
}

writeFileSync(
  new URL('../content/index.json', import.meta.url),
  JSON.stringify({ index: INDEX_NAME, model: EMBEDDING_MODEL, clauses: clauses.length, hash: await indexHash(clauses) }, null, 2) + '\n',
)
console.log(`Indexed ${clauses.length} clauses in "${INDEX_NAME}".`)
