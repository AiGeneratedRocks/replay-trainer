/** Legacy events the plan fires on window. Subscribe before they exist; they are not all emitted yet. */
export type RtLegacyEvent = 'rt:ready' | 'rt:session' | 'rt:ended'

export type RtOpenCall = { name: string; args: unknown[] }

export function getRt(): RtApi | undefined {
  return window.__rt
}

export function onLegacy(event: RtLegacyEvent, handler: (ev: Event) => void): () => void {
  window.addEventListener(event, handler)
  return () => window.removeEventListener(event, handler)
}

type OpenHandler = (name: string, args: unknown[]) => void
type CloseHandler = (name?: string) => void

let openHandler: OpenHandler | null = null
let closeHandler: CloseHandler | null = null
const pendingOpens: RtOpenCall[] = []
const pendingCloses: (string | undefined)[] = []

/** UIHost subscribes on mount. Opens that arrive first stay queued. */
export function subscribeOpens(handler: OpenHandler): () => void {
  openHandler = handler
  const queued = pendingOpens.splice(0)
  for (const call of queued) handler(call.name, call.args)
  return () => {
    if (openHandler === handler) openHandler = null
  }
}

function emitOpen(name: string, args: unknown[]): void {
  if (openHandler) openHandler(name, args)
  else pendingOpens.push({ name, args })
}

export function subscribeCloses(handler: CloseHandler): () => void {
  closeHandler = handler
  const queued = pendingCloses.splice(0)
  for (const name of queued) handler(name)
  return () => {
    if (closeHandler === handler) closeHandler = null
  }
}

function emitClose(name?: string): void {
  if (closeHandler) closeHandler(name)
  else pendingCloses.push(name)
}

/** Real RTUI. open('feedback') shows the React feedback dialog. */
export function installRtui(queue: RtOpenCall[]): void {
  const api: RtUiApi = {
    version: 1,
    ready: true,
    open(name: string, ...args: unknown[]) {
      emitOpen(name, args)
    },
    close(name?: string) {
      emitClose(name)
    },
  }
  window.RTUI = api
  for (const call of queue.splice(0)) api.open(call.name, ...call.args)
  window.dispatchEvent(new Event('rtui:ready'))
}
