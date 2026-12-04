import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/fonts.css'
import { Theme } from '@astryxdesign/core/theme'
import { createRoot } from 'react-dom/client'
import { Ticket } from './screens/Ticket'
import { replayTheme } from './theme'

let started = false

/** One root inside the legacy #side shell. Safe to call from the loader and from main. */
export function mountTicket(): void {
  if (started) return
  const host = document.getElementById('ticket-root')
  if (!host) return
  started = true
  createRoot(host).render(
    <Theme theme={replayTheme} mode="dark">
      <Ticket />
    </Theme>,
  )
}
