import { lazy, Suspense, useEffect, useState } from 'react'
import { subscribeOpens } from './bridge'

const Feedback = lazy(() => import('./screens/Feedback').then((m) => ({ default: m.Feedback })))
const Summary = lazy(() => import('./screens/Summary').then((m) => ({ default: m.Summary })))

/** Screens opened through window.RTUI. Each one mounts only while it is open. */
export function UIHost() {
  const [feedback, setFeedback] = useState(0)
  const [summary, setSummary] = useState<{ key: number; auto: boolean } | null>(null)
  useEffect(() => subscribeOpens((name, args) => {
    if (name === 'feedback') setFeedback((n) => n + 1)
    if (name === 'summary') setSummary((cur) => ({ key: (cur?.key ?? 0) + 1, auto: args[0] === true }))
  }), [])
  if (feedback === 0 && summary == null) return null
  return (
    <Suspense fallback={null}>
      {feedback > 0 ? <Feedback key={feedback} onClose={() => setFeedback(0)} /> : null}
      {summary ? <Summary key={summary.key} auto={summary.auto} onClose={() => setSummary(null)} /> : null}
    </Suspense>
  )
}
