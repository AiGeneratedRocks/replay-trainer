/** Legacy app API from docs/app.js (`window.__rt = { ... }`). */
interface RtApi {
  readonly chart: unknown
  readonly S: unknown
  openStartModal: () => void
  openFeedback: () => void
  openAnalytics: () => void
  [key: string]: unknown
}

interface RtUiStub {
  open: (name: string, ...args: unknown[]) => void
}

interface RtUiApi extends RtUiStub {
  version: number
  ready: true
}

interface Window {
  __rt?: RtApi
  RTUI?: RtUiApi | RtUiStub
}
