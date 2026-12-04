import { lazy, Suspense, useEffect, useState } from 'react'
import { subscribeOpens } from './bridge'

const Feedback = lazy(() => import('./screens/Feedback').then((m) => ({ default: m.Feedback })))

/** Screens opened through window.RTUI. Each one mounts only while it is open. */
export function UIHost() {
  const [feedback, setFeedback] = useState(0)
  useEffect(() => subscribeOpens((name) => {
    if (name === 'feedback') setFeedback((n) => n + 1)
  }), [])
  if (feedback === 0) return null
  return (
    <Suspense fallback={null}>
      <Feedback key={feedback} onClose={() => setFeedback(0)} />
    </Suspense>
  )
}
