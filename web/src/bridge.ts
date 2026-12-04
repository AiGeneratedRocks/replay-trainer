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

/** Real RTUI. Stage A has no screens yet, so open accepts the call and returns. */
export function installRtui(queue: RtOpenCall[]): void {
  const api: RtUiApi = {
    version: 1,
    ready: true,
    open() {},
  }
  window.RTUI = api
  for (const call of queue.splice(0)) api.open(call.name, ...call.args)
  window.dispatchEvent(new Event('rtui:ready'))
}
