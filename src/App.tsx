import { lazy, Suspense, useEffect } from 'react'
import { AskPage } from './AskPage.tsx'

const ResultsPage = lazy(() => import('./ResultsPage.tsx'))

export function App({ path }: { path: string }) {
  const results = path.replace(/\/$/, '') === '/results'
  useEffect(() => {
    if (results) document.title = 'Test results | Ask the Handbook'
  }, [results])

  return results ? <Suspense><ResultsPage /></Suspense> : <AskPage />
}
