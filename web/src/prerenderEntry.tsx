import { renderToString } from 'react-dom/server'
import { Theme } from '@astryxdesign/core/theme'
import { generateThemeCSS } from '../../node_modules/@astryxdesign/core/dist/theme/generateThemeRules.js'
import { Ticket } from './screens/Ticket'
import { replayTheme } from './theme'

/** Neutral ticket markup. The pre-hydration script fills live numbers into this DOM. */
export function renderTicketHtml(): string {
  return renderToString(
    <Theme theme={replayTheme} mode="dark">
      <Ticket />
    </Theme>,
  )
}

export function themeParts(): { prose: string; component: string } {
  const warnings: string[] = []
  const css = generateThemeCSS(replayTheme, warnings)
  if (warnings.length) console.warn(warnings.join('\n'))
  return { prose: css.prose || '', component: css.component || '' }
}
