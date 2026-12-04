import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/fonts.css'
import { Theme } from '@astryxdesign/core/theme'
import { createRoot } from 'react-dom/client'
import { UIHost } from './UIHost'
import { installRtui, type RtOpenCall } from './bridge'
import { replayTheme } from './theme'

export function install(queue: RtOpenCall[]): void {
  const host = document.getElementById('rt-react')
  if (host) {
    createRoot(host).render(
      <Theme theme={replayTheme} mode="dark">
        <UIHost />
      </Theme>,
    )
  }
  installRtui(queue)
  void import('./ticketMount').then((mod) => { mod.mountTicket() })
}
