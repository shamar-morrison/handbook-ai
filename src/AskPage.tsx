import { ArrowRightIcon } from '@phosphor-icons/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react'
import savedAnswers from '../content/saved-answers.json'
import type { AskError, AskResult } from '../shared/api.ts'
import { clauseById } from '../shared/handbook-content.ts'
import { MAX_QUESTION_LENGTH } from '../shared/limits.ts'
import { retryText } from '../shared/retry.ts'
import { suggestions, type SavedAnswers } from '../shared/suggestions.ts'
import { askQuestion } from './ask.ts'
import { ClauseText, Handbook } from './Handbook.tsx'
import { HowItWorks } from './HowItWorks.tsx'
import { Cover, Layout } from './Layout.tsx'
import { loadTurnstile } from './turnstile.ts'

const saved = (savedAnswers as SavedAnswers).answers
let turnstile: Promise<unknown> | undefined

type State =
  | { kind: 'idle' }
  | { kind: 'loading'; question: string; needsCheck: boolean }
  | { kind: 'answered'; question: string; answer: string; isSaved: boolean; source: ReturnType<typeof sources> }
  | { kind: 'failed'; error: AskError }

function sources(result: AskResult) {
  const cited = new Set(result.status === 'answered' ? result.citations : [])
  const ids = [...new Set([...cited].map((id) => id.split('.')[0]))]
  return { cited, ids }
}

const noSource = { cited: new Set<string>(), ids: [] }

export function AskPage() {
  const [question, setQuestion] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [panel, setPanel] = useState<{ target: string }>()
  const widget = useRef<HTMLDivElement>(null)
  const reply = useRef<HTMLDivElement>(null)
  const loading = state.kind === 'loading'
  const needsCheck = state.kind === 'loading' && state.needsCheck
  const asked = 'question' in state ? state.question : undefined
  const { cited, ids } = state.kind === 'answered' ? state.source : noSource
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  const fullHandbook = useRef<HTMLButtonElement>(null)

  useEffect(() => { turnstile ??= loadTurnstile().catch(() => {}) }, [])

  useLayoutEffect(() => {
    if (!panel && returnFocus.current) {
      const opener = returnFocus.current
      returnFocus.current = null
      const button = opener.isConnected ? opener : fullHandbook.current
      button?.focus()
      return
    }
    if (state.kind === 'idle' || document.querySelector('dialog:modal')) return
    reply.current?.scrollIntoView({ block: 'nearest' })
    if (state.kind === 'answered' && state.isSaved && !panel) reply.current?.focus({ preventScroll: true })
  }, [state, panel])

  const closePanel = useCallback(() => {
    setPanel(undefined)
  }, [])

  function openPanel(opener: HTMLButtonElement, target: string) {
    returnFocus.current = opener
    setPanel({ target })
  }

  function answer(text: string, result: AskResult, isSaved: boolean) {
    const source = sources(result)
    setState({ kind: 'answered', question: text, answer: result.answer, isSaved, source })
    const target = source.ids[0]
    if (target) setPanel((current) => current && { target })
  }

  async function submit(event: SyntheticEvent) {
    event.preventDefault()
    const text = question.trim()
    if (!text || loading || !widget.current) return
    setState({ kind: 'loading', question: text, needsCheck: false })
    setQuestion('')
    const response = await askQuestion(text, widget.current, (needed) => {
      setState((current) => (current.kind === 'loading' ? { ...current, needsCheck: needed } : current))
    })
    if (response.ok) {
      answer(text, response.result, false)
    } else {
      setState({ kind: 'failed', error: response.error })
      setQuestion((current) => current || text)
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) void submit(event)
  }

  return (
    <>
      <Layout handbook={
        <button ref={fullHandbook} type="button" aria-expanded={!!panel} onClick={(event) => {
          if (panel) closePanel()
          else openPanel(event.currentTarget, ids[0] ?? 'topic-0')
        }}>
          Full handbook
        </button>
      }>
        <Cover compact={state.kind !== 'idle'} title={<>Ask <em>the</em> <span>Handbook</span></>}>
          This sample staff handbook is for a fictional homewares shop.
        </Cover>
        <div>
          <form onSubmit={submit}>
            <div className="box">
              <textarea
                aria-label="Your question" rows={1} required maxLength={MAX_QUESTION_LENGTH}
                value={question} placeholder={asked ? 'Ask another question' : 'Type your question here'}
                onChange={(event) => setQuestion(event.target.value)} onKeyDown={onKeyDown}
              />
              <button type="submit" disabled={loading}>Ask <ArrowRightIcon aria-hidden /></button>
            </div>
            <div ref={widget} className={needsCheck ? 'human-check' : undefined} />
          </form>

          <div ref={reply} className="reply" aria-live="polite" aria-atomic="true" tabIndex={-1}>
            {asked && <h2>{asked}</h2>}
            {loading && <p className="answer">{needsCheck ? 'Tick the box above to get your answer.' : 'Checking the handbook…'}</p>}
            {state.kind === 'failed' && <Failure error={state.error} />}
            {state.kind === 'answered' && (
              <div className="response" key={state.question}>
                <p className="answer">{state.answer}</p>
                {state.isSaved && <p className="saved">Saved answer</p>}
                {ids.map((id) => {
                  const clause = clauseById.get(id)!
                  return (
                    <section key={id} className="source">
                      <div className="source-title">
                        <h3>{clause.title}</h3>
                        <button type="button" onClick={(event) => openPanel(event.currentTarget, id)}>
                          See in handbook <ArrowRightIcon aria-hidden />
                        </button>
                      </div>
                      <ClauseText clause={clause} cited={cited} />
                    </section>
                  )
                })}
              </div>
            )}
          </div>

          <section className="suggestions">
            <h2>Suggested questions</h2>
            <ul>
              {suggestions.filter((suggestion) => suggestion.toLowerCase() !== asked?.toLowerCase()).map((suggestion) => (
                <li key={suggestion}>
                  <button type="button" disabled={loading} onClick={() => {
                    if (question.trim() === suggestion) setQuestion('')
                    answer(suggestion, saved[suggestion], true)
                  }}>
                    {suggestion}<ArrowRightIcon aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <footer>
            This app doesn't store your questions. Cloudflare's AI models process them to write each answer.
          </footer>
        </div>
        <HowItWorks />
      </Layout>
      {panel && <Handbook cited={cited} panel={panel} onClose={closePanel} />}
    </>
  )
}

function Failure({ error }: { error: AskError }) {
  const outOfQuota = error.error === 'site_limit' || error.error === 'visitor_limit'
  return (
    <div className="failure">
      <p className="answer">{error.message}</p>
      {outOfQuota && <p>{error.retryAt && `${retryText(error.retryAt)} `}The suggested questions still work.</p>}
    </div>
  )
}
