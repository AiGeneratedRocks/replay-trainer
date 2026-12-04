/** @jsxImportSource preact */
import './ticket.css'
import { render } from 'preact'
import { Ticket } from './screens/Ticket'

let started = false

/** Mount once, inside the legacy #side shell. Pending stays until this commit's click handlers exist. */
export function mountTicket(): void {
  if (started) return
  const host = document.getElementById('ticket-root')
  if (!host) return
  const go = () => {
    if (started || !window.__rt) return
    started = true
    host.setAttribute('data-ticket-pending', '')
    render(<Ticket />, host)
  }
  if (window.__rt) go()
  else window.addEventListener('rt:ready', go, { once: true })
}
