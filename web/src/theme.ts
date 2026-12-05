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
 */
export const replayTheme = defineTheme({
  name: 'replay',
  extends: neutralTheme,
  tokens: {
    '--color-background-body': ['#ffffff', '#131722'],
    '--color-background-surface': ['#ffffff', '#1e222d'],
    '--color-background-card': ['#ffffff', '#1e222d'],
    '--color-background-popover': ['#ffffff', '#1e222d'],
    '--color-background-muted': ['#f0f3fa', '#131722'],
    '--color-border': ['#e0e3eb', '#2a2e39'],
    '--color-border-emphasized': ['#d6d9e0', '#2a2e39'],
    '--color-border-control': ['#e0e3eb', '#2a2e39'],
    '--color-text-primary': ['#131722', '#d1d4dc'],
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
