/** Pull the Astryx rules a prerendered ticket uses, plus the theme variables those rules read. */

function classNames(html: string): Set<string> {
  const names = new Set<string>()
  const re = /class="([^"]*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) m[1].split(/\s+/).forEach((name) => { if (name) names.add(name) })
  return names
}

function lineHits(line: string, names: Set<string>): boolean {
  for (const name of names) {
    let from = 0
    const needle = '.' + name
    while ((from = line.indexOf(needle, from)) !== -1) {
      const after = line.charCodeAt(from + needle.length)
      const word = (after >= 48 && after <= 57) || (after >= 65 && after <= 90) || (after >= 97 && after <= 122) || after === 45 || after === 95
      if (!word) return true
      from += needle.length
    }
  }
  return false
}

export function ticketCss(html: string, astryxCss: string, prose: string, component: string): string {
  const names = classNames(html)
  const kept: string[] = []
  for (const line of astryxCss.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('@layer') || trimmed === '}') continue
    if (trimmed.startsWith(':root,')) continue
    if (trimmed.startsWith('@property') || trimmed.startsWith('@keyframes')) continue
    if (lineHits(trimmed, names)) kept.push(trimmed)
  }
  const body = kept.join('\n')
  const extra: string[] = []
  for (const line of astryxCss.split('\n')) {
    const trimmed = line.trim()
    if (trimmed.startsWith('@property')) {
      const prop = trimmed.slice('@property'.length).trim().split(/\s/)[0]
      if (prop && body.includes(prop)) extra.push(trimmed)
    } else if (trimmed.startsWith('@keyframes')) {
      const name = trimmed.slice('@keyframes'.length).trim().split('{')[0].trim()
      if (name && body.includes(name)) extra.push(trimmed)
    }
  }
  return [
    '@layer reset, legacy, astryx-base, astryx-theme;',
    prose ? `@layer reset {\n${prose}\n}` : '',
    `@layer astryx-base {\n${extra.join('\n')}\n${body}\n}`,
    component ? `@layer astryx-theme {\n${component}\n}` : '',
    '#ticket-root [hidden]{display:none !important}',
  ].filter(Boolean).join('\n')
}
