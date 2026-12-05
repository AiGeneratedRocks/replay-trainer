/** Fills and drives the prerendered ticket until React hydrates. No React. */

type Bag = Record<string, unknown>
type Preset = { value?: string; on?: boolean }

const PRERENDER_SIG = [
  '$10,000.00', '$10,000.00', '$0.00', 'flat', '$0.00', 'flat', '-', '-', '-', 'Open short', 'Open long',
  'market', '', 'size', '1', '', '', '',
  '1', 'pct', '', 'price', 'Pts', '0', '', '', 'price',
  'Start a session to trade.', '0', '0',
].join('\u0001')

function sig(s: Bag): string {
  const list = Array.isArray(s.presets) ? s.presets as Preset[] : []
  return [
    s.equity, s.balance, s.pnl, s.pnlTone, s.sess, s.sessTone,
    s.bid, s.ask, s.spread, s.sellLabel, s.buyLabel,
    s.type, s.limit, s.sizeMode, s.size, s.sizeUnit, s.unitLbl,
    list.map((p) => textOf(p.value) + (p.on ? '*' : '')).join(','),
    s.riskVal, s.riskMode, s.riskHint, s.stopMode, s.ptsLabel, s.usdDisabled ? '1' : '0',
    s.sl, s.tp, s.stopPlaceholder, s.rr, s.chal ? '1' : '0', s.flatEnabled ? '1' : '0',
  ].map(textOf).join('\u0001')
}

function textOf(v: unknown): string {
  return v == null ? '' : String(v)
}

function hiddenWhen(expr: string, s: Bag): boolean {
  if (expr.charAt(0) === '!') return !s[expr.slice(1)]
  const ne = expr.indexOf('!=')
  if (ne > 0) return String(s[expr.slice(0, ne)]) !== expr.slice(ne + 2)
  const eq = expr.indexOf('=')
  if (eq > 0) return String(s[expr.slice(0, eq)]) === expr.slice(eq + 1)
  return false
}

function payload(el: Element, typed: string | null): Bag | undefined {
  const key = el.getAttribute('data-arg')
  if (!key) return undefined
  const val = typed != null ? typed : (el.getAttribute('data-argval') ?? el.getAttribute('data-value') ?? el.getAttribute('data-v') ?? '')
  return { [key]: val }
}

function boot() {
  const found = document.getElementById('ticket-root')
  if (!found || !found.hasAttribute('data-ticket-pending')) return
  const root = found
  let stopped = false
  let off = function () {}

  function read(): Bag | null {
    const rt = window.__rt
    if (!rt || typeof rt.ticketState !== 'function') return null
    return rt.ticketState() as unknown as Bag
  }

  function presets(s: Bag) {
    const box = document.getElementById('presets')
    const off = document.getElementById('presetTpl')
    const on = document.getElementById('presetTplOn')
    const list = Array.isArray(s.presets) ? s.presets as Preset[] : []
    if (!box || !off) return
    const want = list.map((p) => textOf(p.value) + (p.on ? '*' : '')).join('\n')
    if (box.getAttribute('data-got') === want) return
    box.setAttribute('data-got', want)
    box.querySelectorAll('[data-act="preset"]').forEach((node) => {
      if (node.id !== 'presetTpl' && node.id !== 'presetTplOn') node.remove()
    })
    for (let i = 0; i < list.length; i++) {
      const value = textOf(list[i].value)
      const src = list[i].on && on ? on : off
      const btn = src.cloneNode(true) as HTMLElement
      btn.removeAttribute('id')
      btn.hidden = false
      btn.setAttribute('data-argval', value)
      btn.setAttribute('data-v', value)
      const lab = btn.querySelector('span span')
      if (lab) lab.textContent = value
      box.insertBefore(btn, off)
    }
  }

  function paint() {
    const s = read()
    if (!s || stopped) return
    const next = sig(s)
    if (root.getAttribute('data-sig') === next) return
    if (!root.hasAttribute('data-sig') && next === PRERENDER_SIG) {
      root.setAttribute('data-sig', next)
      return
    }
    root.querySelectorAll<HTMLElement>('[data-text],[data-val],[data-ph],[data-hide],[data-seg],[data-dis],[data-aria],[data-tone]').forEach((el) => {
      if (el.hasAttribute('data-text') && !el.children.length) {
        const text = textOf(s[el.getAttribute('data-text') || ''])
        if (el.textContent !== text) el.textContent = text
      }
      if (el.hasAttribute('data-val')) {
        const input = el as HTMLInputElement
        if (document.activeElement !== input) {
          const text = textOf(s[el.getAttribute('data-val') || ''])
          if (input.value !== text) input.value = text
        }
      }
      if (el.hasAttribute('data-ph')) {
        const text = textOf(s[el.getAttribute('data-ph') || ''])
        if (el.getAttribute('placeholder') !== text) el.setAttribute('placeholder', text)
      }
      if (el.hasAttribute('data-hide')) {
        const hide = hiddenWhen(el.getAttribute('data-hide') || '', s)
        if (el.hidden !== hide) el.hidden = hide
      }
      if (el.hasAttribute('data-seg')) {
        const cur = textOf(s[el.getAttribute('data-seg') || ''])
        el.querySelectorAll<HTMLElement>('[role="radio"]').forEach((btn) => {
          const on = (btn.getAttribute('data-value') || '') === cur
          if (btn.getAttribute('aria-checked') !== (on ? 'true' : 'false')) btn.setAttribute('aria-checked', on ? 'true' : 'false')
          if (btn.tabIndex !== (on ? 0 : -1)) btn.tabIndex = on ? 0 : -1
          if (on) { if (btn.getAttribute('data-selected') !== 'selected') btn.setAttribute('data-selected', 'selected') }
          else if (btn.hasAttribute('data-selected')) btn.removeAttribute('data-selected')
        })
      }
      if (el.hasAttribute('data-dis')) {
        if (s[el.getAttribute('data-dis') || '']) {
          if (el.getAttribute('aria-disabled') !== 'true') el.setAttribute('aria-disabled', 'true')
        } else if (el.hasAttribute('aria-disabled')) el.removeAttribute('aria-disabled')
      }
      if (el.hasAttribute('data-aria')) {
        const text = textOf(s[el.getAttribute('data-aria') || ''])
        if (el.getAttribute('aria-label') !== text) el.setAttribute('aria-label', text)
      }
      if (el.hasAttribute('data-tone')) {
        const tone = textOf(s[el.getAttribute('data-tone') || ''])
        const color = tone === 'up' ? 'up' : tone === 'down' ? 'down' : 'primary'
        if (el.getAttribute('data-color') !== color) el.setAttribute('data-color', color)
      }
    })
    const pts = root.querySelector('#ptsBtn span')
    if (pts) {
      const text = textOf(s.ptsLabel)
      if (pts.textContent !== text) pts.textContent = text
    }
    presets(s)
    root.setAttribute('data-sig', next)
  }

  function onClick(e: Event) {
    if (stopped) return
    const el = (e.target as Element | null)?.closest?.('[data-act]')
    if (!el || !root.contains(el) || el.getAttribute('aria-disabled') === 'true' || el.id === 'presetTpl') return
    window.__rt?.ticketAction?.(el.getAttribute('data-act') || '', payload(el, null))
  }

  function onInput(e: Event) {
    if (stopped) return
    const el = e.target as HTMLInputElement | null
    if (!el || !el.getAttribute('data-act')) return
    window.__rt?.ticketAction?.(el.getAttribute('data-act') || '', payload(el, el.value))
  }

  function stop() {
    if (stopped) return
    stopped = true
    off()
    root.removeEventListener('click', onClick)
    root.removeEventListener('input', onInput)
  }

  function reveal() {
    if (stopped) return
    paint()
    root.removeAttribute('data-ticket-pending')
  }

  function start() {
    if (stopped || !read()) return
    root.addEventListener('click', onClick)
    root.addEventListener('input', onInput)
    const un = window.__rt?.onTicket?.(() => paint())
    if (typeof un === 'function') off = un
    reveal()
  }

  window.__rtTicketStop = stop
  if (window.__rt) start()
  else window.addEventListener('rt:ready', start)
}

boot()
