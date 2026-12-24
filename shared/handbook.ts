/** One citable unit: a sentence or a table row. */
export interface HandbookLine {
  /** Stable citation ID, e.g. "returns-standard.2". */
  id: string
  text: string
  /** Table cells, for display. Only set on table rows. */
  cells?: string[]
}

/** One clause. This is also the unit that gets embedded and retrieved. */
export interface Clause {
  id: string
  topic: string
  title: string
  /** Column headings, when the clause contains a table. */
  columns?: string[]
  lines: HandbookLine[]
}

const HEADING = /^## (.+?) \{#([a-z0-9-]+)\}$/
const DIVIDER = /^\|[\s|:-]+\|$/

const cellsOf = (row: string) => row.slice(1, -1).split('|').map((cell) => cell.trim())

/** Parses one topic file. Each non-empty source line becomes one citable line. */
export function parseTopic(markdown: string): Clause[] {
  const clauses: Clause[] = []
  let topic = ''
  let clause: Clause | undefined

  for (const raw of markdown.split('\n')) {
    const line = raw.trim()
    if (!line || DIVIDER.test(line)) continue

    if (line.startsWith('# ')) {
      topic = line.slice(2)
      continue
    }
    if (line.startsWith('## ')) {
      const match = HEADING.exec(line)
      if (!match) throw new Error(`Clause heading has no {#id}: ${line}`)
      clause = { id: match[2], topic, title: match[1], lines: [] }
      clauses.push(clause)
      continue
    }
    if (!clause) throw new Error(`Text appears before the first clause: ${line}`)

    if (line.startsWith('|')) {
      const cells = cellsOf(line)
      if (!clause.columns) {
        clause.columns = cells
        continue
      }
      const columns = clause.columns
      const text = cells.map((cell, i) => `${columns[i]}: ${cell}`).join('; ')
      clause.lines.push({ id: nextId(clause), text, cells })
    } else {
      clause.lines.push({ id: nextId(clause), text: line })
    }
  }
  return clauses
}

const nextId = (clause: Clause) => `${clause.id}.${clause.lines.length + 1}`

export function assertUniqueIds(clauses: Clause[]) {
  const seen = new Set<string>()
  for (const { id } of clauses) {
    if (seen.has(id)) throw new Error(`Duplicate clause ID: ${id}`)
    seen.add(id)
  }
}
