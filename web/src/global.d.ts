interface FeedbackForm {
  category: string
  message: string
  rating: number | null
}

interface FeedbackContext {
  symbol: string | null
  sessionId: string | null
  timeframe: string
  ui: { layout: string; dock: boolean; mobile: boolean }
  device: { w: number; h: number; dpr: number; mobile: boolean; ua: string }
}

interface FeedbackReport {
  category: string
  message: string
  rating: number | null
  session: string | null
  symbol: string | null
  sentAt: string
  device: { w: number; h: number } | null
  errors: unknown[]
}

interface FeedbackApi {
  readonly CATEGORIES: readonly string[]
  kindOf: (url?: string) => 'download' | 'discord' | 'telegram' | 'json'
  report: (form: FeedbackForm, ctx?: FeedbackContext) => FeedbackReport
  send: (report: FeedbackReport, cfg?: RtFeedback) => Promise<'sent' | 'downloaded'>
}

interface RtFeedback {
  FEEDBACK_WEBHOOK_URL?: string
  TELEGRAM_CHAT_ID?: string
}

type SummaryTone = 'up' | 'down' | 'flat'

interface SummaryStat {
  label: string
  value: string
  tone: SummaryTone
}

interface SummaryData {
  title: string
  subtitle: string
  ended: boolean
  openPosition: boolean
  pnlText: string
  pnlTone: SummaryTone
  equitySvg: string
  kpis: SummaryStat[]
  costs: SummaryStat[]
  raw: {
    pnl: number
    trades: number
    winRate: number
    avgR: number | null
    totalR: number | null
    profitFactor: number
    maxDD: number
    maxDDPct: number
    best: number
    worst: number
    gross: number
    spread: number
    comm: number
    funding: number
    net: number
  }
}

/** Legacy app API from docs/app.js (`window.__rt = { ... }`). */
interface RtApi {
  readonly chart: unknown
  readonly S: unknown
  openStartModal: () => void
  openFeedback: () => void
  openAnalytics: () => void
  showSummary: (auto?: boolean) => void
  summaryData: (auto?: boolean) => SummaryData | null
  exportCsv: () => void
  exportRecap: () => void
  fbContext: () => FeedbackContext
  toast: (kind: string, title: string, msg?: string) => void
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
  Feedback?: FeedbackApi
  RT_FEEDBACK?: RtFeedback
}
