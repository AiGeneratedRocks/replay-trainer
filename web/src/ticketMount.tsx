import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Theme } from '@astryxdesign/core/theme'
import { Ticket } from './screens/Ticket'
import { replayTheme } from './theme'

let started = false

type Caret = { id: string; start: number | null; end: number | null }

function captureFocus(host: HTMLElement): Caret | null {
  const el = document.activeElement
  if (!el || !host.contains(el) || !(el instanceof HTMLInputElement) || !el.id) return null
  return { id: el.id, start: el.selectionStart, end: el.selectionEnd }
}

function restoreFocus(caret: Caret | null) {
  if (!caret) return
  const el = document.getElementById(caret.id)
  if (!(el instanceof HTMLInputElement)) return
  el.focus()
  try {
    if (caret.start != null && caret.end != null) el.setSelectionRange(caret.start, caret.end)
  } catch { /* number inputs on some engines reject a range */ }
}

/** Replace the prerendered ticket with the live React tree in one commit. */
export function mountTicket(): void {
  if (started) return
  const host = document.getElementById('ticket-root')
  if (!host) return
  if (window.__rtHoldTicket) {
    window.__rtReleaseTicket = () => {
      window.__rtHoldTicket = false
      mountTicket()
    }
    return
  }
  started = true
  const caret = captureFocus(host)
  window.__rtTicketStop?.()
  const root = createRoot(host)
  flushSync(() => {
    root.render(
      <Theme theme={replayTheme} mode="dark">
        <Ticket />
      </Theme>,
    )
  })
  restoreFocus(caret)
  host.removeAttribute('data-ticket-pending')
  window.__rtTicketHydrated = true
}
