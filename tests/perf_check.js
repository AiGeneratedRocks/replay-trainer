// Cold-load timings for the static app. Prints numbers only (no pass/fail).
//   URL=http://localhost:18860 NODE_PATH=/workspace/pwtest/node_modules node tests/perf_check.js
//
// (a) window.__rt is defined (legacy init finished).
// (b) First-visit ready screen: a fresh profile has no session, so no candles are drawn.
//     The stable signal is the Go gate visible (#gate not hidden) and the chart canvas
//     mounted (#chart canvas). If a session is restored instead, (b) is __rt.chart and __rt.S.
// CPU is throttled 4x via CDP. Each sample is a new browser context (no service-worker cache).
// Bytes are the sum of JS and CSS response bodies on that load.
const { chromium } = require('playwright')

const URL = process.env.URL || 'http://localhost:8777'
const DESK = { width: 1440, height: 900 }
const PHONE = { width: 412, height: 915 }
const RUNS = Number(process.env.RUNS || 9)

function median(xs) {
  const a = [...xs].sort((x, y) => x - y)
  const i = Math.floor(a.length / 2)
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2
}

async function once(browser, viewport, mobile) {
  const ctx = await browser.newContext({
    viewport,
    isMobile: !!mobile,
    hasTouch: !!mobile,
    deviceScaleFactor: 1,
  })
  if (process.env.SIDE === '1') await ctx.addInitScript(() => { window.__PERF_SIDE = true })
  await ctx.addInitScript(() => {
    window.RT_CLOUD_OVERRIDE = { url: '', token: '', profile: 'perf' }
    if (window.__PERF_SIDE) localStorage.setItem('rt.settings', JSON.stringify({ side: true }))
    const t0 = performance.now()
    window.__perfMarks = { rt: 0, ready: 0, buy: 0 }
    const iv = setInterval(() => {
      if (!window.__perfMarks.rt && window.__rt) window.__perfMarks.rt = performance.now() - t0
      const gate = document.getElementById('gate')
      const canvas = document.querySelector('#chart canvas')
      const session = window.__rt && window.__rt.chart && window.__rt.S
      const firstVisit = gate && !gate.hidden && canvas
      if (!window.__perfMarks.ready && (session || firstVisit)) window.__perfMarks.ready = performance.now() - t0
      if (!window.__perfMarks.buy) {
        const buy = document.getElementById('buy')
        // clickable = visible + app ready (__rt) + no ticket still waiting for its handlers ([data-ticket-pending])
        if (buy && window.__rt && !document.querySelector('[data-ticket-pending]')) {
          const r = buy.getBoundingClientRect()
          if (r.width > 0 && r.height > 0) window.__perfMarks.buy = performance.now() - t0
        }
      }
      const done = window.__perfMarks.rt && window.__perfMarks.ready && (!window.__PERF_SIDE || window.__perfMarks.buy)
      if (done) clearInterval(iv)
    }, 16)
  })
  const page = await ctx.newPage()
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  let js = 0
  let css = 0
  page.on('response', async (res) => {
    const url = res.url().split('?')[0]
    const ct = (res.headers()['content-type'] || '').toLowerCase()
    const isJs = url.endsWith('.js') || ct.includes('javascript')
    const isCss = url.endsWith('.css') || ct.includes('text/css')
    if (!isJs && !isCss) return
    if (!res.ok()) return
    let n = Number(res.headers()['content-length'] || 0)
    if (!n) {
      try { n = (await res.body()).length } catch { n = 0 }
    }
    if (isJs) js += n
    else css += n
  })
  await page.goto(URL, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => {
    const m = window.__perfMarks
    return !!(m && m.rt && m.ready && (!window.__PERF_SIDE || m.buy))
  }, null, { timeout: 60000 })
  const marks = await page.evaluate(() => window.__perfMarks)
  await ctx.close()
  return { rt: marks.rt, ready: marks.ready, buy: marks.buy || 0, js, css }
}

async function sample(browser, name, viewport, mobile) {
  const rows = []
  for (let i = 0; i < RUNS; i++) rows.push(await once(browser, viewport, mobile))
  const line = (key) => median(rows.map((r) => r[key]))
  console.log(`${name} __rt median ${Math.round(line('rt'))} ms`)
  console.log(`${name} ready median ${Math.round(line('ready'))} ms`)
  console.log(`${name} #buy (clickable) median ${Math.round(line('buy'))} ms`)
  console.log(`${name} js bytes ${Math.round(line('js'))}`)
  console.log(`${name} css bytes ${Math.round(line('css'))}`)
}

;(async () => {
  const browser = await chromium.launch()
  await sample(browser, 'desktop', DESK, false)
  await sample(browser, 'phone', PHONE, true)
  await browser.close()
})().catch((e) => { console.error('PERF FAIL', e); process.exit(1) })
