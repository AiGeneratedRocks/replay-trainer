import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

/** P&L text colors. Text has no built-in up/down; the theme adds them. */
declare module '@astryxdesign/core/Text' {
  interface TextColorMap {
    up: true
    down: true
  }
}

/**
 * Dark TradingView palette on the neutral theme.
 * Both tuple halves match: the app is dark mode only.
 */
export const replayTheme = defineTheme({
  name: 'replay',
  extends: neutralTheme,
  tokens: {
    '--color-background-body': ['#131722', '#131722'],
    '--color-background-surface': ['#1e222d', '#1e222d'],
    '--color-background-card': ['#1e222d', '#1e222d'],
    '--color-background-popover': ['#1e222d', '#1e222d'],
    '--color-background-muted': ['#131722', '#131722'],
    '--color-border': ['#2a2e39', '#2a2e39'],
    '--color-border-emphasized': ['#2a2e39', '#2a2e39'],
    '--color-border-control': ['#2a2e39', '#2a2e39'],
    '--color-text-primary': ['#d1d4dc', '#d1d4dc'],
    '--color-accent': ['#2962ff', '#2962ff'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-text-accent': ['#2962ff', '#2962ff'],
    '--color-icon-accent': ['#2962ff', '#2962ff'],
    '--color-success': ['#089981', '#089981'],
    '--color-on-success': ['#ffffff', '#ffffff'],
    '--color-error': ['#f23645', '#f23645'],
    '--color-on-error': ['#ffffff', '#ffffff'],
    '--color-text-success': ['#089981', '#089981'],
    '--color-text-error': ['#f23645', '#f23645'],
  },
  components: {
    text: {
      'color:up': { color: 'var(--color-text-success)' },
      'color:down': { color: 'var(--color-text-error)' },
    },
  },
})
