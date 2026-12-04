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

window.RTUI = {
  open(name: string, ...args: unknown[]) {
    queue.push({ name, args })
    void load()
  },
}

void whenLegacy().then(whenIdle).then(() => load())
