/** Fills and drives the prerendered ticket until React hydrates. No React. */

type Bag = Record<string, unknown>
type Preset = { value?: string }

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
    const tpl = document.getElementById('presetTpl')
    const list = Array.isArray(s.presets) ? s.presets as Preset[] : []
    if (!box || !tpl) return
    const want = list.map((p) => textOf(p.value)).join('\n')
    if (box.getAttribute('data-got') === want) return
    box.setAttribute('data-got', want)
    box.querySelectorAll('[data-act="preset"]').forEach((node) => { if (node.id !== 'presetTpl') node.remove() })
    for (let i = 0; i < list.length; i++) {
      const value = textOf(list[i].value)
      const btn = tpl.cloneNode(true) as HTMLElement
      btn.removeAttribute('id')
      btn.hidden = false
      btn.setAttribute('data-argval', value)
      btn.setAttribute('data-v', value)
      const lab = btn.querySelector('span span')
      if (lab) lab.textContent = value
      box.insertBefore(btn, tpl)
    }
  }

  function paint() {
    const s = read()
    if (!s || stopped) return
    root.querySelectorAll<HTMLElement>('[data-text]').forEach((el) => {
      if (el.children.length) return
      const next = textOf(s[el.getAttribute('data-text') || ''])
      if (el.textContent !== next) el.textContent = next
    })
    root.querySelectorAll<HTMLInputElement>('[data-val]').forEach((el) => {
      if (document.activeElement === el) return
      const next = textOf(s[el.getAttribute('data-val') || ''])
      if (el.value !== next) el.value = next
    })
    root.querySelectorAll<HTMLElement>('[data-ph]').forEach((el) => {
      const next = textOf(s[el.getAttribute('data-ph') || ''])
      if (el.getAttribute('placeholder') !== next) el.setAttribute('placeholder', next)
    })
    root.querySelectorAll<HTMLElement>('[data-hide]').forEach((el) => {
      el.hidden = hiddenWhen(el.getAttribute('data-hide') || '', s)
    })
    root.querySelectorAll<HTMLElement>('[data-seg]').forEach((el) => {
      const cur = textOf(s[el.getAttribute('data-seg') || ''])
      el.querySelectorAll<HTMLElement>('[role="radio"]').forEach((btn) => {
        const on = (btn.getAttribute('data-value') || '') === cur
        btn.setAttribute('aria-checked', on ? 'true' : 'false')
        btn.tabIndex = on ? 0 : -1
        if (on) btn.setAttribute('data-selected', 'selected')
        else btn.removeAttribute('data-selected')
      })
    })
    root.querySelectorAll<HTMLElement>('[data-dis]').forEach((el) => {
      if (s[el.getAttribute('data-dis') || '']) el.setAttribute('aria-disabled', 'true')
      else el.removeAttribute('aria-disabled')
    })
    root.querySelectorAll<HTMLElement>('[data-aria]').forEach((el) => {
      el.setAttribute('aria-label', textOf(s[el.getAttribute('data-aria') || '']))
    })
    root.querySelectorAll<HTMLElement>('[data-tone]').forEach((el) => {
      const tone = textOf(s[el.getAttribute('data-tone') || ''])
      el.setAttribute('data-color', tone === 'up' ? 'up' : tone === 'down' ? 'down' : 'primary')
    })
    presets(s)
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
    // Leave the ticket unlaid-out (content-visibility) until the next task so
    // the app's own ready mark is not charged for the ticket's first layout.
    // Listeners are already on, so a click in that gap is not dropped.
    setTimeout(reveal, 0)
  }

  window.__rtTicketStop = stop
  if (window.__rt) start()
  else window.addEventListener('rt:ready', start)
}

boot()
