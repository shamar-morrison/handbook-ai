import { CaretDownIcon, ListIcon, XIcon } from '@phosphor-icons/react'
import { memo, useLayoutEffect, useRef, type KeyboardEvent } from 'react'
import type { Clause, HandbookLine } from '../shared/handbook.ts'
import { clauses } from '../shared/handbook-content.ts'

const topics = [...new Set(clauses.map((clause) => clause.topic))].map((name) => ({
  name,
  clauses: clauses.filter((clause) => clause.topic === name),
}))

interface HandbookProps {
  cited: ReadonlySet<string>
  panel: { target: string }
  onClose: () => void
}

export const Handbook = memo(function Handbook({ cited, panel, onClose }: HandbookProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const book = useRef<HTMLDivElement>(null)
  const contents = useRef<HTMLSelectElement>(null)

  function jump(id: string) {
    const page = book.current!
    const heading = document.getElementById(id)!
    const section = heading.closest('section')!
    const title = section.querySelector('h2')!
    // The topic title sticks to the top, so leave room for it above a clause.
    const [target, room] = heading === title ? [section, 0] : [heading, title.offsetHeight + 12]
    page.scrollTop += target.getBoundingClientRect().top - page.getBoundingClientRect().top - room
    heading.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    const wide = matchMedia('(min-width: 1024px)')
    function show() {
      const focused = document.activeElement
      dialog.close()
      if (wide.matches) dialog.show()
      else dialog.showModal()
      if (focused instanceof HTMLElement && dialog.contains(focused)) focused.focus({ preventScroll: true })
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape' && wide.matches) onClose()
    }
    show()
    wide.addEventListener('change', show)
    document.addEventListener('keydown', escape)
    return () => {
      wide.removeEventListener('change', show)
      document.removeEventListener('keydown', escape)
      dialog.close()
    }
  }, [onClose])

  useLayoutEffect(() => { jump(panel.target) }, [panel])

  // Keep keyboard navigation inside the modal, including from a focused heading.
  function trapTab(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab' || !event.currentTarget.matches(':modal')) return
    if (event.shiftKey && event.target === contents.current) {
      event.preventDefault()
      book.current?.focus()
    } else if (!event.shiftKey && book.current?.contains(event.target as Node)) {
      event.preventDefault()
      contents.current?.focus()
    }
  }

  return (
    <dialog ref={dialogRef} aria-label="Staff handbook" onKeyDown={trapTab} onCancel={onClose}>
      <div className="book-tools">
        <span>Staff handbook</span>
        <label>
          <ListIcon aria-hidden />Topics<CaretDownIcon aria-hidden />
          <select ref={contents} aria-label="Jump to topic" value="" onChange={(event) => jump(event.target.value)}>
            <option disabled value="">Jump to topic</option>
            {topics.map(({ name }, i) => <option key={name} value={`topic-${i}`}>{name}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Close handbook" onClick={onClose}><XIcon aria-hidden /></button>
      </div>
      <div className="book" ref={book} tabIndex={0} role="region" aria-label="Handbook text">
        {topics.map((topic, i) => (
          <section key={topic.name}>
            <h2 id={`topic-${i}`} tabIndex={-1}>{topic.name}</h2>
            {topic.clauses.map((clause) => (
              <div key={clause.id} className="clause">
                <h3 id={clause.id} tabIndex={-1}>{clause.title}</h3>
                <ClauseText clause={clause} cited={cited} />
              </div>
            ))}
          </section>
        ))}
      </div>
    </dialog>
  )
})

export function ClauseText({ clause, cited }: { clause: Clause; cited: ReadonlySet<string> }) {
  const sentences = clause.lines.filter((line) => !line.cells)
  const rows = clause.lines.filter((line) => line.cells)
  const text = (line: HandbookLine, content: string) =>
    cited.has(line.id) ? <mark>{content}</mark> : content

  return (
    <>
      <p>{sentences.map((line) => <span key={line.id}>{text(line, line.text)} </span>)}</p>
      {rows.length > 0 && (
        <table>
          <thead><tr>{clause.columns!.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
          <tbody>
            {rows.map((line) => (
              <tr key={line.id}>
                {line.cells!.map((cell, i) => <td key={clause.columns![i]}>{text(line, cell)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
