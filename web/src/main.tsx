import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/fonts.css'
import { createRoot } from 'react-dom/client'
import { UIHost } from './UIHost'
import { installRtui, type RtOpenCall } from './bridge'
import { ThemeRoot } from './ThemeRoot'

export function install(queue: RtOpenCall[]): void {
  const host = document.getElementById('rt-react')
  if (host) {
    createRoot(host).render(
      <ThemeRoot>
        <UIHost />
      </ThemeRoot>,
    )
  }
  installRtui(queue)
  void import('./ticketMount').then((mod) => { mod.mountTicket() })
}
