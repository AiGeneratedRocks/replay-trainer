import { useEffect, useState, type ButtonHTMLAttributes } from 'react'
import { HStack, VStack } from '@astryxdesign/core/Layout'
import { TextInput } from '@astryxdesign/core/TextInput'

type Step = 'title' | 'class' | 'market' | 'session' | 'mode' | 'challenge' | 'loading' | 'error'

const SESSIONS = [
  { id: 'asia', title: 'Asia', clock: '09:00', zone: 'Asia/Tokyo', place: 'Tokyo', hours: '6h', icon: '🌏' },
  { id: 'london', title: 'London', clock: '08:00', zone: 'Europe/London', place: 'London', hours: '7h', icon: '🇬🇧' },
  { id: 'ny', title: 'New York', clock: '09:30', zone: 'America/New_York', place: 'New York', hours: '6.5h', icon: '🗽' },
  { id: 'random', title: 'Random', clock: '', zone: '', place: '', hours: '', icon: '🎲' },
] as const

const MODES = [
  { id: 'free', title: 'Free Play', icon: '▶', detail: 'Random day in your session. Pause and speed up whenever.' },
  { id: 'strict', title: 'Real-Time', icon: '⏱', detail: 'Hardcore. 1x only. No skipping ahead.' },
  { id: 'challenge', title: 'Prop Challenge', icon: '🏆', detail: 'Pass a funded-account challenge. This resets the account.' },
] as const

const STEP_COPY: Record<'class' | 'market' | 'session' | 'mode' | 'challenge', { title: string; sub: string }> = {
  class: { title: 'Pick a market', sub: 'Crypto, forex, indices, commodities — or surprise me.' },
  market: { title: 'Pick your market', sub: 'One market, or a random name from this class.' },
  session: { title: 'Which session?', sub: 'The open you want on the clock.' },
  mode: { title: 'Pick your game mode', sub: 'Free play, real-time, or a funded-account challenge.' },
  challenge: { title: 'Prop Challenge', sub: 'Pick a firm. Starting resets this account.' },
}

function classIcon(id: string): string {
  if (id === 'crypto') return '₿'
  if (id === 'forex') return '💱'
  if (id === 'indices') return '📈'
  if (id === 'commodities') return '🛢️'
  return '🎲'
}

function wallTime(zone: string, hh: number, mm: number): Date {
  const now = new Date()
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const [y, m, d] = day.split('-').map(Number)
  const want = Date.UTC(y, m - 1, d, hh, mm)
  let utc = want
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' })
  for (let i = 0; i < 3; i++) {
    const parts = fmt.formatToParts(new Date(utc))
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
    const got = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'))
    utc -= got - want
  }
  return new Date(utc)
}

function sessionLine(id: string): string {
  const s = SESSIONS.find((x) => x.id === id)
  if (!s || s.id === 'random') return 'One of the three sessions'
  const [hh, mm] = s.clock.split(':').map(Number)
  const yours = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(wallTime(s.zone, hh, mm))
  return `${s.clock} ${s.place} · ${yours} your time · ${s.hours}`
}

function crumb(view: StartModalData, step: Step): string {
  if (step === 'title') return ''
  const bits: string[] = []
  const mk = view.markets.find((m) => m.id === view.pick.market)
  bits.push(mk ? mk.label : 'Market')
  if (step !== 'class') {
    if (view.pick.market === 'any') bits.push('Random')
    else if (view.pick.sym) {
      const row = view.instruments.find((i) => i.sym === view.pick.sym)
      bits.push(row ? row.short : view.pick.sym)
    } else if (step !== 'market') bits.push('Random')
  }
  if (step === 'mode' || step === 'challenge' || step === 'loading' || step === 'error' || (step === 'session' && view.pick.session)) {
    const sess = { asia: 'Asia', london: 'London', ny: 'New York', random: 'Random' }[view.pick.session]
    if (sess) bits.push(sess)
  }
  if (step === 'challenge' || (view.pick.gameMode === 'challenge' && step !== 'mode' && step !== 'session' && step !== 'market' && step !== 'class')) bits.push('Prop Challenge')
  else if ((step === 'loading' || step === 'error') && view.pick.gameMode === 'free') bits.push('Free Play')
  else if ((step === 'loading' || step === 'error') && view.pick.gameMode === 'strict') bits.push('Real-Time')
  return bits.filter(Boolean).join(' › ')
}

function stepProgress(step: Step, market: string): { n: number; total: number } | null {
  const chain: Step[] = market === 'any' && step !== 'class'
    ? ['class', 'session', 'mode', 'challenge']
    : ['class', 'market', 'session', 'mode', 'challenge']
  const i = chain.indexOf(step)
  if (i < 0) return null
  return { n: i + 1, total: chain.length }
}

function MenuCard({
  hint,
  icon,
  title,
  detail,
  selected,
  ...props
}: {
  hint?: number
  icon: string
  title: string
  detail?: string
  selected?: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...props} className={selected ? 'gm-card is-on' : 'gm-card'}>
      {hint != null ? <span className="gm-key">{hint}</span> : null}
      <span className="gm-ico" aria-hidden="true">{icon}</span>
      <span className="gm-name">{title}</span>
      {detail ? <span className="gm-detail">{detail}</span> : null}
    </button>
  )
}

function LoadingMarket() {
  return (
    <VStack className="gm-stage gm-loading" gap={3} hAlign="center">
      <span className="gm-spin" aria-hidden="true" />
      <p className="gm-load">LOADING MARKET…</p>
    </VStack>
  )
}

export function Start({ onClose }: { force: boolean; onClose: () => void }) {
  const [view, setView] = useState<StartModalData | null>(() => window.__rt?.startModalData() ?? null)
  const [step, setStep] = useState<Step>('title')
  const [mode, setMode] = useState<'free' | 'strict' | 'challenge'>('free')
  const [err, setErr] = useState('')
  const [backTo, setBackTo] = useState<Step>('mode')

  function apply(patch: StartPickPatch) {
    const next = window.__rt?.setPick(patch)
    if (next) setView(next)
    return next
  }

  async function launch(patch?: StartPickPatch) {
    setStep('loading')
    setErr('')
    try {
      await window.__rt?.start(patch ? { pick: patch } : undefined)
      onClose()
    } catch (e) {
      const fail = e as { cancel?: boolean; message?: string }
      if (fail && fail.cancel) { setStep(backTo); return }
      setErr(fail?.message || 'Could not start that market.')
      setStep('error')
    }
  }

  function back() {
    if (step === 'loading') return
    if (step === 'title') { onClose(); return }
    if (step === 'class') setStep('title')
    else if (step === 'market') setStep('class')
    else if (step === 'session') setStep(view?.pick.market === 'any' ? 'class' : 'market')
    else if (step === 'mode') setStep('session')
    else if (step === 'challenge') setStep('mode')
    else if (step === 'error') setStep(backTo)
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); return }
      if (e.key === 'Enter') {
        const active = document.activeElement as HTMLElement | null
        if (active && active.closest('#startModal') && active.tagName === 'BUTTON') return
        e.preventDefault()
        if (step === 'title') document.getElementById('gmPlay')?.click()
        else document.getElementById('startGo')?.click()
        return
      }
      if (/^[1-9]$/.test(e.key)) {
        const root = document.querySelector('#gmClass, #gmMarket, #gmSession, #gmMode, #gmFirms')
        const card = root?.querySelectorAll('button')[Number(e.key) - 1] as HTMLButtonElement | undefined
        if (card) { e.preventDefault(); card.click() }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (!view) {
    return (
      <VStack id="startModal" className="gm-root" gap={0} padding={0}>
        <LoadingMarket />
      </VStack>
    )
  }

  const running = !!view.session.running
  const showClose = step === 'title' || running
  const build = (typeof window !== 'undefined' && window.RT_BUILD) || 'dev'
  const progress = stepProgress(step, view.pick.market)
  const copy = progress && step !== 'loading' && step !== 'error' && step !== 'title' ? STEP_COPY[step] : null

  return (
    <VStack id="startModal" className="gm-root" gap={0} padding={0}>
      {step !== 'loading' ? (
        <HStack className="gm-bar" hAlign="between" vAlign="center">
          {step !== 'title' ? (
            <button type="button" id="gmBack" className="gm-back" onClick={back}>Back <kbd>Esc</kbd></button>
          ) : null}
          {progress && copy ? (
            <VStack className="gm-step" gap={1} hAlign="center">
              <span className="gm-pill">{`STEP ${progress.n} / ${progress.total}`}</span>
              <span id="gmCrumb" className="gm-crumb">{crumb(view, step)}</span>
            </VStack>
          ) : null}
          {showClose ? (
            <button type="button" id="startClose" className="gm-close" onClick={onClose}>Close</button>
          ) : null}
        </HStack>
      ) : null}

      {step === 'title' ? (
        <VStack className="gm-stage gm-title" gap={4} hAlign="center">
          <VStack gap={2} hAlign="center" className="gm-hero">
            <h1 className="gm-logo">REPLAY <span>TRAINER</span></h1>
            <p className="gm-tag">Real market days. Real speed. Get your reps in.</p>
          </VStack>
          <VStack className="gm-actions" gap={2} hAlign="center">
            <button type="button" id="gmPlay" className="gm-play" onClick={() => setStep('class')}>Play</button>
            {running ? <button type="button" id="gmContinue" className="gm-secondary" onClick={onClose}>Continue</button> : null}
            {view.lastSetup ? (
              <button
                type="button"
                id="gmQuick"
                className="gm-secondary"
                onClick={() => {
                  const s = view.lastSetup
                  if (!s) return
                  setBackTo(s.gameMode === 'challenge' ? 'challenge' : 'mode')
                  void launch({
                    market: s.market,
                    sym: s.sym,
                    session: s.session,
                    gameMode: s.gameMode,
                    mode: 'random',
                    chalOn: s.gameMode === 'challenge',
                    chalPreset: s.chalPreset || undefined,
                    chalSize: s.chalSize || undefined,
                  })
                }}
              >{`Quick play: ${view.lastSetup.label}`}</button>
            ) : null}
          </VStack>
          <div id="gmTheme" className="gm-theme" role="radiogroup" aria-label="Colour theme">
            <button type="button" data-gm-theme="dark" className="gm-theme-opt" onClick={() => window.__rt?.setTheme('dark')}>Dark</button>
            <button type="button" data-gm-theme="light" className="gm-theme-opt" onClick={() => window.__rt?.setTheme('light')}>Light</button>
          </div>
          <HStack className="gm-links" gap={3} hAlign="center">
            <button type="button" className="gm-link" onClick={() => { onClose(); window.__rt?.openAnalytics() }}>Stats</button>
            <button type="button" className="gm-link" onClick={() => window.HOTKEYS?.openHelp()}>Help</button>
            <button type="button" className="gm-link" onClick={() => window.RTUI?.open('chartSettings')}>Settings</button>
          </HStack>
        </VStack>
      ) : null}

      {copy && step === 'class' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <VStack gap={1} hAlign="center" className="gm-head">
            <h2 className="gm-h">{copy.title}</h2>
            <p className="gm-sub">{copy.sub}</p>
          </VStack>
          <VStack id="gmClass" className="gm-grid" gap={0} padding={0}>
            {view.markets.map((m, i) => (
              <MenuCard
                key={m.id}
                hint={i < 9 ? i + 1 : undefined}
                icon={classIcon(m.id)}
                title={m.label}
                detail={m.detail}
                data-m={m.id}
                onClick={() => {
                  apply({ market: m.id, sym: '' })
                  setStep(m.id === 'any' ? 'session' : 'market')
                }}
              />
            ))}
          </VStack>
        </VStack>
      ) : null}

      {copy && step === 'market' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <VStack gap={1} hAlign="center" className="gm-head">
            <h2 className="gm-h">{copy.title}</h2>
            <p className="gm-sub">{copy.sub}</p>
          </VStack>
          <VStack id="gmMarket" className="gm-grid gm-grid-market" gap={0} padding={0}>
            <MenuCard hint={1} icon="🎲" title="Random market" detail="Surprise me in this class" data-s="" onClick={() => { apply({ sym: '' }); setStep('session') }} />
            {view.instruments.map((inst, i) => (
              <MenuCard
                key={inst.sym}
                hint={i + 1 < 9 ? i + 2 : undefined}
                icon={classIcon(view.pick.market)}
                title={inst.short}
                detail={inst.name || inst.sym}
                data-s={inst.sym}
                onClick={() => { apply({ sym: inst.sym }); setStep('session') }}
              />
            ))}
          </VStack>
        </VStack>
      ) : null}

      {copy && step === 'session' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <VStack gap={1} hAlign="center" className="gm-head">
            <h2 className="gm-h">{copy.title}</h2>
            <p className="gm-sub">{copy.sub}</p>
          </VStack>
          <VStack id="gmSession" className="gm-grid" gap={0} padding={0}>
            {SESSIONS.map((s, i) => (
              <MenuCard
                key={s.id}
                hint={i + 1}
                icon={s.icon}
                title={s.title}
                detail={sessionLine(s.id)}
                data-sess={s.id}
                onClick={() => { apply({ session: s.id }); setStep('mode') }}
              />
            ))}
          </VStack>
        </VStack>
      ) : null}

      {copy && step === 'mode' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <VStack gap={1} hAlign="center" className="gm-head">
            <h2 className="gm-h">{copy.title}</h2>
            <p className="gm-sub">{copy.sub}</p>
          </VStack>
          <VStack id="gmMode" className="gm-grid" gap={0} padding={0}>
            {MODES.map((m, i) => (
              <MenuCard
                key={m.id}
                hint={i + 1}
                icon={m.icon}
                title={m.title}
                detail={m.detail}
                selected={mode === m.id}
                aria-pressed={mode === m.id}
                data-mode={m.id}
                onClick={() => {
                  setMode(m.id)
                  if (m.id === 'challenge') {
                    setBackTo('challenge')
                    apply({ gameMode: 'challenge', chalOn: true })
                    setStep('challenge')
                    return
                  }
                  apply({ gameMode: m.id, chalOn: false })
                }}
              />
            ))}
          </VStack>
          <button type="button" id="startGo" className="gm-go" onClick={() => { setBackTo('mode'); void launch({ gameMode: mode, chalOn: false, mode: 'random' }) }}>Start ▶</button>
        </VStack>
      ) : null}

      {copy && step === 'challenge' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <VStack gap={1} hAlign="center" className="gm-head">
            <h2 className="gm-h">{copy.title}</h2>
            <p className="gm-sub">{copy.sub}</p>
          </VStack>
          <VStack id="gmFirms" className="gm-grid" gap={0} padding={0}>
            {view.challenge.presets.map((p, i) => (
              <MenuCard
                key={p.id}
                hint={i < 9 ? i + 1 : undefined}
                icon="🏆"
                title={p.label}
                detail={p.note}
                selected={view.pick.chalPreset === p.id}
                aria-pressed={view.pick.chalPreset === p.id}
                data-preset={p.id}
                onClick={() => apply({ chalPreset: p.id })}
              />
            ))}
          </VStack>
          <label className="gm-size">
            <span>Account size</span>
            <select id="chalSize" value={view.challenge.size} onChange={(e) => apply({ chalSize: e.target.value })}>
              {view.challenge.sizes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          {view.challenge.custom ? (
            <HStack className="gm-custom" gap={2} wrap="wrap" hAlign="center">
              <TextInput id="chalTarget" label="Profit target %" value={view.pick.custom.target} inputMode="decimal" onChange={(value) => apply({ custom: { target: value } })} />
              <TextInput id="chalDaily" label="Daily loss limit %" value={view.pick.custom.daily} inputMode="decimal" onChange={(value) => apply({ custom: { daily: value } })} />
              <TextInput id="chalDD" label="Max drawdown %" value={view.pick.custom.dd} inputMode="decimal" onChange={(value) => apply({ custom: { dd: value } })} />
              <TextInput id="chalCons" label="Consistency %" value={view.pick.custom.cons} inputMode="decimal" placeholder="off" onChange={(value) => apply({ custom: { cons: value } })} />
            </HStack>
          ) : null}
          <p id="chalInfo" className="gm-rules">{view.challenge.text}</p>
          {view.challenge.warn ? <p className="gm-warn">{view.challenge.warn}</p> : null}
          <button type="button" id="startGo" className="gm-go" onClick={() => { setBackTo('challenge'); void launch({ gameMode: 'challenge', chalOn: true, mode: 'random' }) }}>Start ▶</button>
        </VStack>
      ) : null}

      {step === 'loading' ? <LoadingMarket /> : null}

      {step === 'error' ? (
        <VStack className="gm-stage" gap={3} hAlign="center">
          <p id="startError" className="gm-err">{err}</p>
          <button type="button" id="gmRetry" className="gm-go" onClick={() => { setBackTo(mode === 'challenge' ? 'challenge' : 'mode'); void launch() }}>Try again</button>
        </VStack>
      ) : null}

      {step === 'title' ? (
        <HStack className="gm-foot" hAlign="between" vAlign="center">
          <span className="gm-played">sessions played: <span id="playedCount">{String(view.played)}</span></span>
          <span id="rt-build">{`Build ${build}`}</span>
        </HStack>
      ) : null}
    </VStack>
  )
}
