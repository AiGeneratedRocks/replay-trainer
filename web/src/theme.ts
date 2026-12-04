import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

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
  },
})
