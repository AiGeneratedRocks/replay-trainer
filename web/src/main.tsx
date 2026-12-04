import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/theme.css'
import { Theme } from '@astryxdesign/core/theme'
import { createRoot } from 'react-dom/client'
import { defaultThemeSlug, themes } from '../../astryx-themes.js'
import { UIHost } from './UIHost'
import { installRtui, type RtOpenCall } from './bridge'

export function install(queue: RtOpenCall[]): void {
  const host = document.getElementById('rt-react')
  if (host) {
    createRoot(host).render(
      <Theme theme={themes[defaultThemeSlug]} mode="dark">
        <UIHost />
      </Theme>,
    )
  }
  installRtui(queue)
}
