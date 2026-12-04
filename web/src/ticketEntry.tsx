/** Tiny head entry. React parses only when the ticket is actually needed. */

function sideOn(): boolean {
  try {
    const raw = localStorage.getItem('rt.settings')
    return !!(raw && JSON.parse(raw).side)
  } catch {
    return false
  }
}

function phone(): boolean {
  return window.matchMedia('(max-width: 760px), (max-height: 500px)').matches
}

function loadTicket(): void {
  void import('./ticketMount').then((mod) => { mod.mountTicket() })
}

window.__rtLoadTicket = loadTicket

if (sideOn() || phone()) {
  // Desktop: only when the ticket is open. Phone: always, so the sheet opens at once
  // and #buy exists even while the sheet is closed (same as the old ticket).
  loadTicket()
} else {
  // Panel is closed. Mount after __rt so #chalCard and the other ticket nodes exist
  // (the old markup was always in the page) without sitting on the Buy timer.
  const later = () => {
    const run = () => loadTicket()
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1500 })
    else window.setTimeout(run, 1)
  }
  if (window.__rt) later()
  else window.addEventListener('rt:ready', later, { once: true })
}
