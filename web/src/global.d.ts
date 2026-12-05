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
  tiles?: SummaryStat[]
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
    bestStreak?: number
    gross: number
    spread: number
    comm: number
    funding: number
    net: number
  }
}

type AnaTone = 'up' | 'down' | 'flat'

interface AnaStat {
  label: string
  value: string
  tone: AnaTone
}

interface AnaOption {
  value: string
  label: string
}

interface AnaFilters {
  sym?: string
  setup?: string
  side?: string
  result?: string
  mistake?: string
}

interface AnaGroupRow extends Record<string, unknown> {
  key: string
  n: string
  win: string
  net: string
  netTone: AnaTone
  exp: string
  expTone: AnaTone
}

interface AnaHour {
  hour: number
  label: string
  title: string
  pct: number
  up: boolean
}

interface AnaTradeRow extends Record<string, unknown> {
  uid: string
  id: string
  sym: string
  side: string
  sideTone: AnaTone
  exit: string
  setup: string
  mistakes: number
  pnl: string
  pnlTone: AnaTone
  r: string
}

interface AnalyticsData {
  filters: {
    sym: AnaOption[]
    setup: AnaOption[]
    side: AnaOption[]
    result: AnaOption[]
    mistake: AnaOption[]
  }
  countText: string
  kpis: AnaStat[]
  costs: AnaStat[]
  equitySvg: string
  hasHours: boolean
  tables: { setup: AnaGroupRow[]; sym: AnaGroupRow[]; emotion: AnaGroupRow[]; mistake: AnaGroupRow[] }
  tz: string
  hours: AnaHour[]
  trades: AnaTradeRow[]
}

interface TradeTag {
  setup: string
  emotion: string
  mistakes: string[]
  note: string
}

interface TradeFact {
  label: string
  value: string
  tone: AnaTone
}

interface TradeData {
  title: string
  subtitle: string
  facts: TradeFact[]
  tag: TradeTag
  setups: string[]
  emotions: string[]
  mistakes: string[]
}

interface TradeShots {
  entry: string | null
  exit: string | null
}

interface StartMarket {
  id: string
  label: string
  detail: string
}

interface StartInstrument {
  sym: string
  short: string
  name?: string
}

interface StartDepth {
  sym: string
  short: string
  years: string
}

interface StartOption {
  value: string
  label: string
}

interface StartPreset {
  id: string
  label: string
  note: string
  src: string
}

interface StartCustom {
  target: string
  daily: string
  dd: string
  ddType: string
  cons: string
}

interface StartLastSetup {
  market: string
  sym: string
  session: string
  gameMode: string
  chalPreset: string
  chalSize: string
  label: string
}

interface StartPick {
  market: string
  sym: string
  mode: string
  session: string
  gameMode: string
  range: { from: string; to: string }
  chalOn: boolean
  chalPreset: string
  chalSize: string
  custom: StartCustom
  day: string
  time: string
  clock: string
  balance: string
  proxyFill: boolean
}

interface StartPickPatch {
  market?: string
  sym?: string
  mode?: string
  session?: string
  gameMode?: string
  range?: { from?: string; to?: string }
  chalOn?: boolean
  chalPreset?: string
  chalSize?: string
  custom?: Partial<StartCustom>
  day?: string
  time?: string
  clock?: string
  balance?: string
  proxyFill?: boolean
}

interface StartModalData {
  markets: StartMarket[]
  instruments: StartInstrument[]
  showInstruments: boolean
  years: string[]
  rangeInfo: string
  depth: StartDepth[]
  depthSummary: string
  date: { on: boolean; info: string; min: string; max: string; day: string; showClock: boolean }
  times: StartOption[]
  challenge: {
    presets: StartPreset[]
    sizes: StartOption[]
    size: string
    text: string
    warn: string
    src: string
    custom: boolean
    ddTypes: StartOption[]
  }
  pick: StartPick
  session: { running: boolean; resumable: boolean }
  lastSetup: StartLastSetup | null
  played: number
  balHint: string
  startNote: string
}

type TicketTone = 'up' | 'down' | 'flat'

interface TicketPreset {
  value: string
  on: boolean
}

interface TicketDaily {
  label: string
  text: string
  pct: number
  hot: boolean
}

interface TicketChallenge {
  name: string
  status: string
  pnlText: string
  pnlUp: boolean
  pnlDown: boolean
  targetPct: number
  daily: TicketDaily | null
  ddLabel: string
  floorText: string
  ddPct: number
  ddHot: boolean
  consistency: string
  days: string
  block: string
  reason: string
  canClose: boolean
}

interface TicketState {
  equity: string
  balance: string
  pnl: string
  pnlTone: TicketTone
  sess: string
  sessTone: TicketTone
  bid: string
  ask: string
  spread: string
  sellLabel: string
  buyLabel: string
  type: string
  limit: string
  sizeMode: string
  size: string
  sizeUnit: string
  unitLbl: string
  presets: TicketPreset[]
  riskVal: string
  riskMode: string
  riskHint: string
  stopMode: string
  ptsLabel: string
  usdDisabled: boolean
  sl: string
  tp: string
  stopPlaceholder: string
  rr: string
  chal: TicketChallenge | null
  popped: boolean
  side: boolean
  flatEnabled: boolean
  pct: number
  tab: string
  tpsl: boolean
  lev: { on: boolean; value: number; presets: number[] }
  available: string
  margin: string
  maxLong: string
  maxShort: string
  liq: string
  posLine: string
  orders: { id: number; label: string }[]
}

/** Legacy app API from docs/app.js (`window.__rt = { ... }`). */
interface RtApi {
  setTheme: (name: 'light' | 'dark') => void
  themeName: () => 'light' | 'dark'
  readonly chart: unknown
  readonly S: unknown
  openStartModal: (force?: boolean) => void
  startModalData: () => StartModalData
  setPick: (partial: StartPickPatch) => StartModalData
  start: (opts?: { pick?: StartPickPatch }) => Promise<void>
  openFeedback: () => void
  openAnalytics: () => void
  openTrade: (tradeOrUid: unknown) => void
  analyticsData: (filters?: AnaFilters) => AnalyticsData
  tradeData: (uid: string) => TradeData | null
  tradeShots: (uid: string) => Promise<TradeShots>
  setTradeTag: (uid: string, tag: TradeTag) => void
  addSetup: (name: string) => string
  renderDock: () => void
  showSummary: (auto?: boolean) => void
  summaryData: (auto?: boolean) => SummaryData | null
  exportCsv: () => void
  exportRecap: () => void
  ticketState: () => TicketState
  ticketAction: (name: string, payload?: Record<string, unknown>) => void
  onTicket: (cb: () => void) => () => void
  fbContext: () => FeedbackContext
  toast: (kind: string, title: string, msg?: string) => void
  [key: string]: unknown
}

type ChartValue = boolean | number | string

interface ChartControl {
  id: string
  type: 'checkbox' | 'color' | 'number' | 'text' | 'select' | 'segmented' | 'button'
  value: ChartValue
  min?: number
  max?: number
  step?: number | null
  options?: [string, string][]
  label?: string
}

interface ChartRow {
  label: string
  hint?: string
  id?: string
  controls: ChartControl[]
}

interface ChartSection {
  title: string
  id?: string
  rows: ChartRow[]
}

interface ChartSchema {
  tab: string
  title?: string
  subtitle?: string
  tabs: { id: string; name: string }[]
  sections: ChartSection[]
}

interface ChartTemplate {
  name: string
  look: Record<string, unknown>
  tz?: string
}

interface TvSetApi {
  schema: (tab?: string) => ChartSchema
  set: (id: string, value: ChartValue) => ChartSchema
  templates: () => ChartTemplate[]
  applyTemplate: (name: string) => ChartSchema
  saveTemplate: (name: string) => ChartTemplate[]
  deleteTemplate: (name: string) => ChartTemplate[]
  openChart: (tab?: string) => void
  openIndicator: (key: string, tab?: string) => void
  openDrawing: (key: string, index: number, tab?: string) => void
  indSchema: (key: string, tab?: string) => ChartSchema | null
  indSet: (key: string, id: string, value: ChartValue) => ChartSchema | null
  drawSchema: (key: string, index: number, tab?: string) => ChartSchema | null
  drawSet: (key: string, index: number, id: string, value: ChartValue) => ChartSchema | null
}

interface RtUiStub {
  open: (name: string, ...args: unknown[]) => void
  close: (name?: string) => void
}

interface RtUiApi extends RtUiStub {
  version: number
  ready: true
}

interface Window {
  __rt?: RtApi
  __rtHasSession?: () => boolean
  RTUI?: RtUiApi | RtUiStub
  __rtLoadTicket?: () => void
  __rtTicketStop?: () => void
  __rtTicketHydrated?: boolean
  __rtHoldTicket?: boolean
  __rtReleaseTicket?: () => void
  Feedback?: FeedbackApi
  RT_FEEDBACK?: RtFeedback
  RT_BUILD?: string
  TVSET?: TvSetApi
  HOTKEYS?: { openHelp: () => void }
}
