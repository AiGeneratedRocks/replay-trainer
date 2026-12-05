import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { VStack } from '@astryxdesign/core/Layout'
import { subscribeCloses, subscribeOpens } from './bridge'

const Feedback = lazy(() => import('./screens/Feedback').then((m) => ({ default: m.Feedback })))
const Summary = lazy(() => import('./screens/Summary').then((m) => ({ default: m.Summary })))
const Analytics = lazy(() => import('./screens/Analytics').then((m) => ({ default: m.Analytics })))
const Trade = lazy(() => import('./screens/Trade').then((m) => ({ default: m.Trade })))
const Start = lazy(() => import('./screens/Start').then((m) => ({ default: m.Start })))
const ChartSettings = lazy(() => import('./screens/ChartSettings').then((m) => ({ default: m.ChartSettings })))
const IndicatorSettings = lazy(() => import('./screens/ObjectSettings').then((m) => ({ default: m.IndicatorSettings })))
const DrawingSettings = lazy(() => import('./screens/ObjectSettings').then((m) => ({ default: m.DrawingSettings })))

/** Screens opened through window.RTUI. Each one mounts only while it is open. */
export function UIHost() {
  const [feedback, setFeedback] = useState(0)
  const [summary, setSummary] = useState<{ key: number; auto: boolean } | null>(null)
  const [analytics, setAnalytics] = useState(false)
  const [trade, setTrade] = useState<{ n: number; uid: string; back: boolean } | null>(null)
  const [start, setStart] = useState<{ n: number; force: boolean } | null>(null)
  const [chart, setChart] = useState<{ n: number; tab: string } | null>(null)
  const [indicator, setIndicator] = useState<{ n: number; key: string; tab: string } | null>(null)
  const [drawing, setDrawing] = useState<{ n: number; key: string; index: number; tab: string } | null>(null)
  const analyticsOn = useRef(false)
  analyticsOn.current = analytics
  useEffect(() => subscribeOpens((name, args) => {
    if (name === 'feedback') setFeedback((n) => n + 1)
    if (name === 'summary') setSummary((cur) => ({ key: (cur?.key ?? 0) + 1, auto: args[0] === true }))
    if (name === 'analytics') { setTrade(null); setAnalytics(true); window.__rt?.renderDock() }
    if (name === 'trade') {
      const uid = typeof args[0] === 'string' ? args[0] : ''
      if (!uid) return
      const back = analyticsOn.current
      setTrade((cur) => ({ n: (cur?.n ?? 0) + 1, uid, back }))
      setAnalytics(false)
    }
    if (name === 'start') {
      const force = args[0] !== false
      if (!force && window.__rtHasSession?.()) return
      setStart((cur) => ({ n: (cur?.n ?? 0) + 1, force }))
    }
    if (name === 'chartSettings') {
      const next = typeof args[0] === 'string' && args[0] ? args[0] : 'symbol'
      setChart((cur) => ({ n: (cur?.n ?? 0) + 1, tab: next }))
    }
    if (name === 'indicatorSettings') {
      const key = typeof args[0] === 'string' && args[0] ? args[0] : ''
      if (!key) return
      const tab = typeof args[1] === 'string' && args[1] ? args[1] : 'inputs'
      setDrawing(null)
      setIndicator((cur) => ({ n: (cur?.n ?? 0) + 1, key, tab }))
    }
    if (name === 'drawingSettings') {
      const key = typeof args[0] === 'string' && args[0] ? args[0] : ''
      const index = typeof args[1] === 'number' ? args[1] : Number(args[1])
      if (!key || !Number.isFinite(index)) return
      const tab = typeof args[2] === 'string' && args[2] ? args[2] : 'style'
      setIndicator(null)
      setDrawing((cur) => ({ n: (cur?.n ?? 0) + 1, key, index, tab }))
    }
  }), [])
  useEffect(() => subscribeCloses((name) => {
    if (name && name !== 'indicatorSettings' && name !== 'drawingSettings') return
    setIndicator(null)
    setDrawing(null)
  }), [])
  useEffect(() => {
    const close = () => setStart(null)
    window.addEventListener('rt:start-close', close)
    return () => window.removeEventListener('rt:start-close', close)
  }, [])
  const startSlot = start
    ? <Start key={start.n} force={start.force} onClose={() => setStart(null)} />
    : <VStack id="startModal" hidden />
  if (feedback === 0 && summary == null && !analytics && trade == null && start == null && chart == null && indicator == null && drawing == null) return startSlot

  function closeTrade() {
    const back = trade?.back
    setTrade(null)
    window.__rt?.renderDock()
    // Escape's default action still runs after this click. Open analytics on the next turn so that key does not close it too.
    if (back) window.setTimeout(() => setAnalytics(true), 0)
  }

  return (
    <Suspense fallback={<VStack id="startModal" hidden />}>
      {startSlot}
      {chart ? <ChartSettings key={chart.n} tab={chart.tab} onClose={() => setChart(null)} /> : null}
      {indicator ? <IndicatorSettings key={indicator.n} indKey={indicator.key} tab={indicator.tab} onClose={() => setIndicator(null)} /> : null}
      {drawing ? <DrawingSettings key={drawing.n} drawKey={drawing.key} index={drawing.index} tab={drawing.tab} onClose={() => setDrawing(null)} /> : null}
      {feedback > 0 ? <Feedback key={feedback} onClose={() => setFeedback(0)} /> : null}
      {summary ? <Summary key={summary.key} auto={summary.auto} onClose={() => setSummary(null)} /> : null}
      {trade ? (
        <Trade key={trade.n} uid={trade.uid} onClose={closeTrade} />
      ) : analytics ? (
        <Analytics onOpenTrade={(uid) => { setTrade((cur) => ({ n: (cur?.n ?? 0) + 1, uid, back: true })); setAnalytics(false) }} onClose={() => setAnalytics(false)} />
      ) : null}
    </Suspense>
  )
}
