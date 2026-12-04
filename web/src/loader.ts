/** Entry script. React and Astryx stay in a lazy chunk so they do not delay the chart. */

type Call = { name: string; args: unknown[] }

const queue: Call[] = []
let loading: Promise<void> | null = null

function load(): Promise<void> {
  if (loading) return loading
  loading = import('./main')
    .then((mod) => {
      mod.install(queue)
    })
    .catch((err) => {
      loading = null
      throw err
    })
  return loading
}

function whenLegacy(): Promise<void> {
  if (window.__rt) return Promise.resolve()
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      window.removeEventListener('rt:ready', finish)
      window.clearInterval(timer)
      resolve()
    }
    window.addEventListener('rt:ready', finish)
    const timer = window.setInterval(() => {
      if (window.__rt) finish()
    }, 50)
  })
}

function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 1500 })
    else window.setTimeout(resolve, 1500)
  })
}

function ticketVisible(): boolean {
  if (document.body.classList.contains('mobile')) return document.body.classList.contains('sheet-open')
  return document.body.classList.contains('ticket-on')
}

function loadTicket(): Promise<void> {
  return import('./ticketMount')
    .then((mod) => { mod.mountTicket() })
    .catch((err) => { console.error(err) })
}

window.__rtLoadTicket = () => { void loadTicket() }

window.RTUI = {
  open(name: string, ...args: unknown[]) {
    queue.push({ name, args })
    void load()
  },
  close(name?: string) {
    const drop = name ? [name] : ['indicatorSettings', 'drawingSettings']
    for (let i = queue.length - 1; i >= 0; i--) {
      if (drop.indexOf(queue[i].name) >= 0) queue.splice(i, 1)
    }
  },
}

void whenLegacy().then(() => (ticketVisible() ? loadTicket() : Promise.resolve())).then(whenIdle).then(() => load())
