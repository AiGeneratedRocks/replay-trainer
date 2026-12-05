import { useEffect, useState, type ReactNode } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { replayTheme } from './theme'

export function currentTheme(): 'light' | 'dark' {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark'
}

export function ThemeRoot({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<'light' | 'dark'>(currentTheme)
  useEffect(() => {
    const on = (e: Event) => setMode((e as CustomEvent<'light' | 'dark'>).detail)
    window.addEventListener('rt-theme', on)
    setMode(currentTheme())
    return () => window.removeEventListener('rt-theme', on)
  }, [])
  return <Theme theme={replayTheme} mode={mode}>{children}</Theme>
}
