// TradingView Supercharts keyboard shortcuts. Ctrl on Windows/Linux is Cmd on Mac.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HOTKEYS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400, MONTH = 30 * DAY;

  function parseIntervalInput(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (!text) return { text: '', hint: '', sec: null, ok: false, disabled: false, unit: '' };
    const m = text.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]*)$/);
    if (!m) return { text, hint: 'Unknown interval', sec: null, ok: false, disabled: false, unit: '' };
    const n = Number(m[1]), u = m[2] || '', ul = u.toLowerCase();
    if (!n) return { text, hint: 'Enter an interval', sec: null, ok: false, disabled: false, unit: u };
    const plural = w => (n === 1 ? '1 ' + w : n + ' ' + w + 's');
    if (ul === 't' || ul === 'tick' || ul === 'ticks' || u === 'T') {
      return { text, hint: plural('tick'), sec: null, ok: true, disabled: false, unit: 'T', kind: 'tick', n, id: n + 'T' };
    }
    if (ul === 's' || ul === 'sec' || ul === 'secs' || ul === 'second' || ul === 'seconds') {
      return { text, hint: plural('second'), sec: n, ok: n >= 1, disabled: false, unit: 's', kind: 'time' };
    }
    if (ul === 'r' || ul === 'rng' || ul === 'range') {
      return { text, hint: n + 'R', sec: null, ok: true, disabled: false, unit: 'R', kind: 'range', n, id: n + 'R' };
    }
    let sec = null, hint = '', unit = u || 'm';
    if (!u || u === 'm' || ul === 'min' || ul === 'mins' || ul === 'minute' || ul === 'minutes') {
      sec = n * 60; hint = plural('minute'); unit = 'm';
    } else if (ul === 'h' || ul === 'hr' || ul === 'hrs' || ul === 'hour' || ul === 'hours') {
      sec = n * 3600; hint = plural('hour'); unit = 'h';
    } else if (ul === 'd' || ul === 'day' || ul === 'days') {
      sec = n * DAY; hint = plural('day'); unit = 'D';
    } else if (ul === 'w' || ul === 'wk' || ul === 'week' || ul === 'weeks') {
      sec = n * 7 * DAY; hint = plural('week'); unit = 'W';
    } else if (u === 'M' || ul === 'mo' || ul === 'mon' || ul === 'month' || ul === 'months') {
      sec = n * MONTH; hint = plural('month'); unit = 'M';
    } else {
      return { text, hint: 'Unknown interval', sec: null, ok: false, disabled: false, unit: u };
    }
    if (!(sec >= 60 && sec <= DAY * 366)) {
      return { text, hint: hint + ' — interval must be between 1 minute and 12 months', sec: null, ok: false, disabled: false, unit };
    }
    return { text, hint, sec: Math.round(sec), ok: true, disabled: false, unit };
  }

  const CATALOG = [
    { group: 'General', action: 'Open the keyboard shortcuts list', win: 'Ctrl + /  or  ?', mac: '⌘ + /  or  ?', status: 'implemented' },
    { group: 'General', action: 'Quick search (symbols, tools, commands)', win: 'Ctrl + K', mac: '⌘ + K', status: 'implemented' },
    { group: 'General', action: 'Find / change symbol', win: 'Ctrl + F  or  type a letter', mac: '⌘ + F  or  type a letter', status: 'implemented' },
    { group: 'General', action: 'Open indicators', win: '/', mac: '/', status: 'implemented' },
    { group: 'General', action: 'Load chart layout', win: '.', mac: '.', status: 'implemented' },
    { group: 'General', action: 'Save chart layout', win: 'Ctrl + S', mac: '⌘ + S', status: 'implemented' },
    { group: 'General', action: 'Chart / app settings', win: 'Ctrl + ,', mac: '⌘ + ,', status: 'implemented' },
    { group: 'General', action: 'Create an alert', win: 'Alt + A', mac: '⌥ + A', status: 'implemented' },
    { group: 'General', action: 'Take a snapshot of the chart', win: 'Alt + S', mac: '⌥ + S', status: 'implemented' },
    { group: 'General', action: 'Download chart image', win: 'Ctrl + Alt + S', mac: '⌘ + ⌥ + S', status: 'implemented' },
    { group: 'General', action: 'Copy chart image', win: 'Ctrl + Shift + S', mac: '⌘ + ⇧ + S', status: 'implemented' },
    { group: 'General', action: 'Share chart image', win: 'Ctrl + Alt + ↑', mac: '⌘ + ⌥ + ↑', status: 'n/a', note: 'No TradingView share-link service in this app; snapshot still downloads.' },
    { group: 'General', action: 'Add the symbol to the watchlist', win: 'Alt + W', mac: '⌥ + W', status: 'implemented' },
    { group: 'General', action: 'Flag the selected watchlist symbol', win: 'Alt + Enter', mac: '⌥ + Enter', status: 'n/a', note: 'Watchlist flags are not in this app. Alt+Enter maximises the chart instead (Trading Platform).' },
    { group: 'General', action: 'Go to a specific date', win: 'Alt + G', mac: '⌥ + G', status: 'implemented' },
    { group: 'General', action: 'Fullscreen chart', win: 'Shift + F', mac: '⇧ + F', status: 'implemented' },
    { group: 'General', action: 'Toggle maximize chart / pane', win: 'Alt + Enter', mac: '⌥ + Enter', status: 'implemented' },
    { group: 'General', action: 'Start keyboard navigation', win: 'Alt + Z', mac: '⌥ + Z', status: 'n/a', note: 'TradingView accessibility mode is not present here.' },

    { group: 'Interval and symbol', action: 'Change interval (opens the Change interval box)', win: 'Digit  or  ,', mac: 'Digit  or  ,', status: 'implemented' },
    { group: 'Interval and symbol', action: 'Apply the typed interval', win: 'Enter', mac: 'Enter', status: 'implemented' },
    { group: 'Interval and symbol', action: 'Cancel the interval box or a menu', win: 'Esc', mac: 'Esc', status: 'implemented' },
    { group: 'Interval and symbol', action: 'Change symbol (search prefilled with that letter)', win: 'Type a letter', mac: 'Type a letter', status: 'implemented' },

    { group: 'Chart and scale', action: 'Move chart 1 bar left / right', win: '←  /  →', mac: '←  /  →', status: 'implemented' },
    { group: 'Chart and scale', action: 'Move further left / right', win: 'Ctrl + ←  /  Ctrl + →', mac: '⌘ + ←  /  ⌘ + →', status: 'implemented' },
    { group: 'Chart and scale', action: 'Scroll a quarter of the screen', win: 'Alt + ←  /  Alt + →', mac: '⌥ + ←  /  ⌥ + →', status: 'implemented' },
    { group: 'Chart and scale', action: 'Zoom in / out', win: 'Ctrl + ↑  /  Ctrl + ↓  or  +  /  −', mac: '⌘ + ↑  /  ⌘ + ↓  or  +  /  −', status: 'implemented' },
    { group: 'Chart and scale', action: 'Move chart left / right with the wheel', win: 'Shift + mouse wheel', mac: '⇧ + mouse wheel', status: 'implemented' },
    { group: 'Chart and scale', action: 'Zoom in a focused area', win: 'Ctrl + mouse wheel', mac: '⌘ + mouse wheel', status: 'implemented' },
    { group: 'Chart and scale', action: 'Jump to the first / last bars', win: 'Home  /  End', mac: 'Home  /  End', status: 'implemented' },
    { group: 'Chart and scale', action: 'Reset chart view', win: 'Alt + R  or  Alt + 0', mac: '⌥ + R  or  ⌥ + 0', status: 'implemented' },
    { group: 'Chart and scale', action: 'Invert the price scale', win: 'Alt + I', mac: '⌥ + I', status: 'implemented' },
    { group: 'Chart and scale', action: 'Logarithmic scale on / off', win: 'Alt + L', mac: '⌥ + L', status: 'implemented' },
    { group: 'Chart and scale', action: 'Percent scale on / off', win: 'Alt + P', mac: '⌥ + P', status: 'implemented' },
    { group: 'Chart and scale', action: 'Toggle maximize pane', win: 'Double-click the pane', mac: 'Double-click the pane', status: 'implemented', note: 'Also the ⛶ button on the pane and Alt+Enter when a multi-chart layout is open.' },
    { group: 'Chart and scale', action: 'Toggle collapse pane', win: 'Ctrl + double-click the pane', mac: '⌘ + double-click the pane', status: 'n/a', note: 'Indicator-pane collapse is not a separate control here.' },

    { group: 'Drawings', action: 'Trend line', win: 'Alt + T', mac: '⌥ + T', status: 'implemented' },
    { group: 'Drawings', action: 'Horizontal line (at the pointer)', win: 'Alt + H', mac: '⌥ + H', status: 'implemented' },
    { group: 'Drawings', action: 'Horizontal ray (at the pointer)', win: 'Alt + J', mac: '⌥ + J', status: 'implemented' },
    { group: 'Drawings', action: 'Vertical line (at the pointer)', win: 'Alt + V', mac: '⌥ + V', status: 'implemented' },
    { group: 'Drawings', action: 'Cross line (at the pointer)', win: 'Alt + C', mac: '⌥ + C', status: 'implemented' },
    { group: 'Drawings', action: 'Fib retracement', win: 'Alt + F', mac: '⌥ + F', status: 'implemented' },
    { group: 'Drawings', action: 'Rectangle', win: 'Alt + Shift + R', mac: '⌥ + ⇧ + R', status: 'implemented' },
    { group: 'Drawings', action: 'Draw a square / circle', win: 'Rectangle or ellipse + Shift', mac: 'Rectangle or ellipse + Shift', status: 'implemented' },
    { group: 'Drawings', action: 'Lock a trend line or channel to 0° / 45° / 90°', win: 'Trend or channel + Shift', mac: 'Trend or channel + Shift', status: 'implemented' },
    { group: 'Drawings', action: 'Enable the measure tool', win: 'Shift + click', mac: '⇧ + click', status: 'implemented' },
    { group: 'Drawings', action: 'Copy the selected drawing', win: 'Ctrl + C', mac: '⌘ + C', status: 'implemented' },
    { group: 'Drawings', action: 'Paste a drawing', win: 'Ctrl + V', mac: '⌘ + V', status: 'implemented' },
    { group: 'Drawings', action: 'Clone a drawing', win: 'Ctrl + drag', mac: '⌘ + drag', status: 'implemented' },
    { group: 'Drawings', action: 'Select multiple drawings', win: 'Ctrl + click', mac: '⌘ + click', status: 'implemented', note: 'Ctrl-click toggles a drawing; Ctrl-drag draws a selection box.' },
    { group: 'Drawings', action: 'Move a drawing horizontally or vertically', win: 'Drag + Shift', mac: 'Drag + Shift', status: 'implemented' },
    { group: 'Drawings', action: 'Move the selected drawing', win: 'Arrow keys (Shift = 10×)', mac: 'Arrow keys (⇧ = 10×)', status: 'implemented' },
    { group: 'Drawings', action: 'Delete the selected drawing', win: 'Delete  or  Backspace', mac: 'Delete  or  Backspace', status: 'implemented' },
    { group: 'Drawings', action: 'Hide or show all drawings', win: 'Ctrl + Alt + H', mac: '⌘ + ⌥ + H', status: 'implemented' },
    { group: 'Drawings', action: 'Undo', win: 'Ctrl + Z', mac: '⌘ + Z', status: 'implemented' },
    { group: 'Drawings', action: 'Redo', win: 'Ctrl + Y  or  Ctrl + Shift + Z', mac: '⌘ + Y  or  ⌘ + ⇧ + Z', status: 'implemented' },
    { group: 'Drawings', action: 'Temporary magnet on / off', win: 'Ctrl + move a point', mac: '⌘ + move a point', status: 'implemented' },
    { group: 'Drawings', action: 'Delete a drawing or indicator under the cursor', win: 'Middle-click', mac: 'Middle-click', status: 'implemented' },
    { group: 'Drawings', action: 'Delete one Fibonacci level', win: 'Ctrl + middle-click', mac: '⌘ + middle-click', status: 'implemented', note: 'Or click the × on a level when the Fib is selected.' },
    { group: 'Drawings', action: 'Gann box fixed increments', win: 'Hold Shift', mac: 'Hold ⇧', status: 'implemented' },
    { group: 'Drawings', action: 'Finish a path or polyline', win: 'Enter', mac: 'Enter', status: 'implemented', note: 'Double-click also finishes the path. Ghost Feed is still not in this app.' },
    { group: 'Drawings', action: 'Partially erase a drawing', win: 'Eraser + Ctrl', mac: 'Eraser + ⌘', status: 'n/a', note: 'The eraser removes the whole object.' },

    { group: 'Watchlist and layouts', action: 'Next / previous chart in a multi-chart layout', win: 'Tab  /  Shift + Tab', mac: 'Tab  /  ⇧ + Tab', status: 'implemented' },
    { group: 'Watchlist and layouts', action: 'Next / previous watchlist symbol (single chart)', win: 'Tab  /  Shift + Tab', mac: 'Tab  /  ⇧ + Tab', status: 'implemented' },
    { group: 'Watchlist and layouts', action: 'Next / previous watchlist symbol when the list is focused', win: '↓  or  Space  /  ↑  or  Shift + Space', mac: '↓  or  Space  /  ↑  or  ⇧ + Space', status: 'implemented' },
    { group: 'Watchlist and layouts', action: 'Select all watchlist symbols', win: 'Ctrl + A', mac: '⌘ + A', status: 'n/a', note: 'No multi-select on the watchlist yet.' },

    { group: 'Trading', action: 'Buy at market', win: 'Shift + B', mac: '⇧ + B', status: 'implemented' },
    { group: 'Trading', action: 'Sell at market', win: 'Shift + S', mac: '⇧ + S', status: 'implemented' },
    { group: 'Trading', action: 'Buy limit at the price under the pointer', win: 'Shift + Alt + B', mac: '⇧ + ⌥ + B', status: 'implemented' },
    { group: 'Trading', action: 'Sell limit at the price under the pointer', win: 'Shift + Alt + S', mac: '⇧ + ⌥ + S', status: 'implemented' },
    { group: 'Trading', action: 'Open or close the order ticket', win: 'Shift + T', mac: '⇧ + T', status: 'implemented' },
    { group: 'Trading', action: 'Open or close the DOM (price ladder)', win: 'Shift + D', mac: '⇧ + D', status: 'n/a', note: 'This app has no Depth of Market ladder.' },
    { group: 'Trading', action: 'Place a limit from a DOM cell', win: 'Click a DOM cell', mac: 'Click a DOM cell', status: 'n/a' },
    { group: 'Trading', action: 'Place a stop from a DOM cell', win: 'Ctrl + click a DOM cell', mac: '⌘ + click a DOM cell', status: 'n/a' },
    { group: 'Trading', action: 'Center DOM data', win: 'Shift + Alt + C', mac: '⇧ + ⌥ + C', status: 'n/a' },

    { group: 'Bar Replay', action: 'Start or stop replay playback', win: 'Shift + ↓', mac: '⇧ + ↓', status: 'implemented', note: 'Disabled during a live session.' },
    { group: 'Bar Replay', action: 'Step forward one tick (one second) in replay', win: 'Shift + →', mac: '⇧ + →', status: 'implemented', note: 'Disabled during a live session.' },

    { group: 'Desktop app only', action: 'Open Settings in the TradingView desktop app', win: 'Ctrl + ,', mac: '⌘ + ,', status: 'implemented', note: 'In this web app the same keys open chart settings. Browser tab shortcuts (Ctrl+T/N/W, Ctrl+1–9, F5, …) stay with the browser.' },
    { group: 'Desktop app only', action: 'New tab, duplicate tab, new window, close, reload, tab switcher', win: 'Ctrl + T / U / N / W / R, Ctrl + Tab, Ctrl + 1–9', mac: '⌘ + T / U / N / W / R, Ctrl + Tab, ⌘ + 1–9', status: 'n/a', note: 'Those keys belong to the browser, not this page.' },

    { group: 'Replay Trainer', action: 'Flatten the open position', win: 'Shift + X', mac: '⇧ + X', status: 'app', note: 'TradingView has no flatten shortcut. Was F.' },
    { group: 'Replay Trainer', action: 'Open the analytics dashboard', win: 'Shift + A', mac: '⇧ + A', status: 'app', note: 'Was A, which now types into symbol search.' },
    { group: 'Replay Trainer', action: 'Journal the last trade', win: 'Shift + J', mac: '⇧ + J', status: 'app', note: 'Was J.' },
    { group: 'Replay Trainer', action: 'Toggle 1-chart / 2-chart layout', win: 'Shift + L', mac: '⇧ + L', status: 'app', note: 'Was L. Alt+L is log scale.' },
  ];

  function isMac() {
    try { return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || ''); } catch (e) { return false; }
  }
  function kbd(s) { return String(s).split(/\s{2}or\s{2}|  or  /).map(p => p.split(/\s*\+\s*/).map(k => '<kbd>' + k.trim() + '</kbd>').join('<span class="hk-plus">+</span>')).join('<span class="hk-or">or</span>'); }

  let host = null;

  function $(id) { return host && host.$ ? host.$(id) : (typeof document !== 'undefined' ? document.getElementById(id) : null); }

  function inField(e) {
    const t = e.target;
    if (!t || !t.closest) return false;
    if (t.closest('#tfBox, #hotkeyDlg, #qkSearch')) return false;
    // React screens portal a native <dialog>. Keys there stay in the form
    // (Astryx textarea, or a widget that is not a plain input).
    if (t.closest('dialog')) return true;
    return !!t.closest('input, textarea, select, [contenteditable="true"]');
  }

  function openInterval(prefill, selectAll) {
    const box = $('tfBox'), inp = $('tfBoxIn'); if (!box || !inp) return;
    box.hidden = false;
    const cur = prefill != null ? String(prefill) : '';
    inp.value = cur;
    syncHint();
    inp.focus();
    try { if (selectAll || !cur) inp.select(); else inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
  }
  function closeInterval() {
    const box = $('tfBox'); if (box) box.hidden = true;
  }
  function intervalOpen() { const box = $('tfBox'); return box && !box.hidden; }
  function syncHint() {
    const inp = $('tfBoxIn'), hint = $('tfBoxHint'), box = $('tfBox'); if (!inp || !hint) return;
    const r = parseIntervalInput(inp.value);
    hint.textContent = r.hint || '';
    hint.classList.toggle('bad', !!(inp.value && !r.ok));
    if (box) box.classList.toggle('disabled', !!r.disabled);
  }
  function applyInterval() {
    const inp = $('tfBoxIn'); if (!inp) return;
    const r = parseIntervalInput(inp.value);
    if (r.disabled) { if (host.toast) host.toast('warn', 'Interval', r.hint); return; }
    if (!r.ok) { if (host.toast) host.toast('warn', 'Interval', r.hint || ('Cannot use “' + inp.value + '”.')); return; }
    closeInterval();
    const tok = r.id || r.sec;
    if (host.setTf) host.setTf(tok);
    if (host.rememberInterval) host.rememberInterval(tok);
  }

  function openHelp() {
    ensureHelp();
    const dlg = $('hotkeyDlg'); if (!dlg) return;
    dlg.hidden = false;
    const q = $('hkQ'); if (q) { q.value = ''; filterHelp(''); setTimeout(() => q.focus(), 0); }
  }
  function closeHelp() { const dlg = $('hotkeyDlg'); if (dlg) dlg.hidden = true; }
  function helpOpen() { const dlg = $('hotkeyDlg'); return dlg && !dlg.hidden; }

  function ensureHelp() {
    if ($('hotkeyDlg')) return;
    if (typeof document === 'undefined') return;
    const mac = isMac();
    const groups = [];
    for (const row of CATALOG) {
      if (row.status === 'n/a' && row.group === 'Desktop app only') continue;
      if (row.status === 'n/a' && /DOM/.test(row.action) && row.group === 'Trading') {
        /* still list Shift+D as not available? skip pure N/A trading DOM clicks */
        if (/DOM cell|Center DOM/.test(row.action)) continue;
      }
      const g = groups.find(x => x.name === row.group) || (groups.push({ name: row.group, rows: [] }), groups[groups.length - 1]);
      g.rows.push(row);
    }
    const el = document.createElement('div');
    el.id = 'hotkeyDlg';
    el.hidden = true;
    el.innerHTML = '<div class="hk-card" role="dialog" aria-label="Keyboard shortcuts">'
      + '<div class="hk-head"><h3>Keyboard shortcuts</h3><input id="hkQ" type="search" placeholder="Search" autocomplete="off"><button type="button" class="icon-btn" id="hkClose" title="Close">×</button></div>'
      + '<div class="hk-body" id="hkBody">'
      + groups.map(g => '<section class="hk-sec" data-g="' + g.name + '"><h4>' + g.name + '</h4>'
        + g.rows.map(r => '<div class="hk-row" data-q="' + (r.action + ' ' + r.win + ' ' + r.mac).toLowerCase() + '"><span class="hk-act">' + r.action + (r.status === 'n/a' ? ' <em>(not in this app)</em>' : r.status === 'app' ? ' <em>(Replay Trainer)</em>' : '') + '</span><span class="hk-keys">' + kbd(mac ? r.mac : r.win) + '</span></div>').join('')
        + '</section>').join('')
      + '</div><p id="rt-build" class="hk-build">Build ' + (typeof window !== 'undefined' && window.RT_BUILD ? window.RT_BUILD : 'dev') + '</p></div>';
    document.body.appendChild(el);
    el.addEventListener('click', ev => { if (ev.target === el) closeHelp(); });
    const close = $('hkClose'); if (close) close.onclick = closeHelp;
    const q = $('hkQ'); if (q) q.addEventListener('input', () => filterHelp(q.value));
  }
  function filterHelp(q) {
    const s = (q || '').trim().toLowerCase();
    document.querySelectorAll('#hotkeyDlg .hk-row').forEach(row => {
      row.hidden = !!(s && !(row.dataset.q || '').includes(s));
    });
    document.querySelectorAll('#hotkeyDlg .hk-sec').forEach(sec => {
      sec.hidden = !sec.querySelector('.hk-row:not([hidden])');
    });
  }

  function openQuick() {
    ensureQuick();
    const box = $('qkSearch'); if (!box) return;
    box.hidden = false;
    const inp = $('qkIn'); if (inp) { inp.value = ''; renderQuick(''); setTimeout(() => inp.focus(), 0); }
  }
  function closeQuick() { const box = $('qkSearch'); if (box) box.hidden = true; }
  function quickOpen() { const box = $('qkSearch'); return box && !box.hidden; }
  function ensureQuick() {
    if ($('qkSearch') || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = 'qkSearch'; el.hidden = true;
    el.innerHTML = '<div class="qk-card"><input id="qkIn" type="search" placeholder="Search symbols, tools, and commands" autocomplete="off"><div id="qkList"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', ev => { if (ev.target === el) closeQuick(); });
    $('qkIn').addEventListener('input', () => renderQuick($('qkIn').value));
    $('qkIn').addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); closeQuick(); }
      if (ev.key === 'Enter') { ev.preventDefault(); const first = $('qkList').querySelector('[data-i]'); if (first) runQuick(+first.dataset.i); }
    });
    $('qkList').addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (b) runQuick(+b.dataset.i); });
  }
  let quickItems = [];
  function renderQuick(q) {
    const s = (q || '').trim().toLowerCase();
    const items = [];
    const cmds = [
      { label: 'Change interval', run: () => { closeQuick(); openInterval(host.tfName && host.tfName(host.settings && host.settings().tf), true); } },
      { label: 'Indicators', run: () => { closeQuick(); host.openIndicators && host.openIndicators(); } },
      { label: 'Chart settings', run: () => { closeQuick(); host.openChartSettings && host.openChartSettings(); } },
      { label: 'Go to date', run: () => { closeQuick(); host.goToDate && host.goToDate(); } },
      { label: 'Keyboard shortcuts', run: () => { closeQuick(); openHelp(); } },
      { label: 'Reset chart', run: () => { closeQuick(); host.resetChart && host.resetChart(); } },
      { label: 'Create alert', run: () => { closeQuick(); host.addAlertAtPointer && host.addAlertAtPointer(); } },
      { label: 'Trade / order ticket', run: () => { closeQuick(); host.toggleTicket && host.toggleTicket(); } },
    ];
    for (const c of cmds) if (!s || c.label.toLowerCase().includes(s)) items.push(c);
    if (host.listSymbols) {
      for (const it of host.listSymbols()) {
        const lab = (it.sym || '') + ' ' + (it.name || '') + ' ' + (it.short || '');
        if (s && !lab.toLowerCase().includes(s)) continue;
        items.push({ label: (it.short || it.sym) + (it.name ? ' — ' + it.name : ''), run: () => { closeQuick(); host.pickSymbol && host.pickSymbol(it.sym); } });
        if (items.length > 30) break;
      }
    }
    quickItems = items;
    const list = $('qkList'); if (!list) return;
    list.innerHTML = items.length ? items.map((it, i) => '<button type="button" data-i="' + i + '">' + it.label.replace(/</g, '&lt;') + '</button>').join('') : '<div class="muted" style="padding:10px">No matches</div>';
  }
  function runQuick(i) { const it = quickItems[i]; if (it && it.run) it.run(); }

  // Mac Option remaps e.key (Option+T is "†"). Shortcuts follow the physical key.
  function eventKey(e) {
    const c = e.code || '';
    if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
    if (/^Digit[0-9]$/.test(c)) return c.slice(5);
    if (/^Numpad[0-9]$/.test(c)) return c.slice(6);
    if (c === 'Minus' || c === 'NumpadSubtract') return '-';
    if (c === 'Equal' || c === 'NumpadAdd') return '+';
    if (c === 'Slash') return '/';
    if (c === 'Comma') return ',';
    if (c === 'Period') return '.';
    const k = e.key || '';
    return k.length === 1 ? k.toLowerCase() : k;
  }

  function startMenuOpen() {
    const m = typeof document !== 'undefined' && document.getElementById('startModal');
    return !!(m && !m.hidden);
  }
  function handle(e) {
    if (!host) return false;
    if (startMenuOpen()) return false;
    const k = e.key;
    const mod = !!(e.ctrlKey || e.metaKey);
    const alt = !!e.altKey;
    const sh = !!e.shiftKey;
    const letter = eventKey(e);

    if (k === 'Escape') {
      if (intervalOpen()) { e.preventDefault(); closeInterval(); return true; }
      if (helpOpen()) { e.preventDefault(); closeHelp(); return true; }
      if (quickOpen()) { e.preventDefault(); closeQuick(); return true; }
      if (host.closeOverlays) host.closeOverlays();
      return true;
    }
    if (intervalOpen()) {
      const inp = $('tfBoxIn');
      if (inp && e.target !== inp) {
        if (k === 'Enter') { e.preventDefault(); applyInterval(); return true; }
        if (k === 'Backspace') { e.preventDefault(); inp.value = inp.value.slice(0, -1); syncHint(); return true; }
        if (k.length === 1 && !mod && !alt) { e.preventDefault(); inp.value += k; syncHint(); return true; }
      }
      return false;
    }
    if (helpOpen() && (k === '/' && mod)) { e.preventDefault(); closeHelp(); return true; }
    if (inField(e)) {
      if (mod && k === '/') { e.preventDefault(); openHelp(); return true; }
      if (mod && !alt && letter === 's') { e.preventDefault(); host.saveLayout && host.saveLayout(); return true; }
      return false;
    }

    if (!mod && !alt && !sh && k === 'Enter') {
      if (host.finishPath && host.finishPath()) { e.preventDefault(); return true; }
    }

    // Ctrl+Alt…
    if (mod && alt && !sh && letter === 'h') { e.preventDefault(); host.toggleHideDrawings && host.toggleHideDrawings(); return true; }
    if (mod && alt && !sh && letter === 's') { e.preventDefault(); host.snapshot && host.snapshot(); return true; }
    if (mod && alt && k === 'ArrowUp') { e.preventDefault(); host.snapshot && host.snapshot(); return true; }

    // Shift+Alt trading
    if (alt && sh && !mod && letter === 'b') { e.preventDefault(); host.limitAtPointer && host.limitAtPointer('long'); return true; }
    if (alt && sh && !mod && letter === 's') { e.preventDefault(); host.limitAtPointer && host.limitAtPointer('short'); return true; }
    if (alt && sh && !mod && letter === 'r') { e.preventDefault(); host.setTool && host.setTool('rect'); return true; }

    // Alt+arrows / Alt+Enter / Alt+0 / Alt letters
    if (alt && !mod) {
      if (k === 'Enter') { e.preventDefault(); if (host.togglePaneMax && host.layoutMode && host.layoutMode() !== '1') { const ok = host.togglePaneMax(0); if (ok) return true; } host.fullscreen && host.fullscreen(); return true; }
      if (k === 'ArrowLeft') { e.preventDefault(); host.scrollBars && host.scrollBars(-Math.round(host.pageBars ? host.pageBars() * 0.25 : 20)); return true; }
      if (k === 'ArrowRight') { e.preventDefault(); host.scrollBars && host.scrollBars(Math.round(host.pageBars ? host.pageBars() * 0.25 : 20)); return true; }
      if (k === '0' || k === 'Digit0') { e.preventDefault(); host.resetChart && host.resetChart(); return true; }
      const altMap = {
        t: () => host.setTool && host.setTool('trend'),
        h: () => host.placeAtPointer ? host.placeAtPointer('hline') : host.setTool('hline'),
        j: () => host.placeAtPointer ? host.placeAtPointer('hray') : host.setTool('hray'),
        v: () => host.placeAtPointer ? host.placeAtPointer('vline') : host.setTool('vline'),
        c: () => host.placeAtPointer ? host.placeAtPointer('xline') : host.setTool('xline'),
        f: () => host.setTool && host.setTool('fib'),
        a: () => host.addAlertAtPointer && host.addAlertAtPointer(),
        s: () => host.snapshot && host.snapshot(),
        w: () => host.addWatch && host.addWatch(),
        g: () => host.goToDate && host.goToDate(),
        i: () => host.toggleInvert && host.toggleInvert(),
        l: () => host.toggleLog && host.toggleLog(),
        p: () => host.togglePct && host.togglePct(),
        r: () => host.resetChart && host.resetChart(),
      };
      if (altMap[letter] && !sh) { e.preventDefault(); altMap[letter](); return true; }
      return false;
    }

    // Ctrl / Cmd
    if (mod) {
      if (k === '/' || letter === '/') { e.preventDefault(); helpOpen() ? closeHelp() : openHelp(); return true; }
      if (letter === 'z') { e.preventDefault(); sh ? (host.redoDraw && host.redoDraw()) : (host.undoDraw && host.undoDraw()); return true; }
      if (letter === 'y') { e.preventDefault(); host.redoDraw && host.redoDraw(); return true; }
      if (letter === 'c' && !sh) { e.preventDefault(); host.copySel && host.copySel(); return true; }
      if (letter === 'v' && !sh) { e.preventDefault(); host.pasteClip && host.pasteClip(); return true; }
      if (letter === 's' && sh) { e.preventDefault(); host.copyImage && host.copyImage(); return true; }
      if (letter === 's') { e.preventDefault(); host.saveLayout && host.saveLayout(); return true; }
      if (letter === 'k') { e.preventDefault(); openQuick(); return true; }
      if (letter === 'f') { e.preventDefault(); host.openSearch && host.openSearch(''); return true; }
      if (letter === ',') { e.preventDefault(); host.openChartSettings && host.openChartSettings(); return true; }
      if (k === 'ArrowLeft') { e.preventDefault(); host.scrollBars && host.scrollBars(-(host.pageBars ? host.pageBars() : 40)); return true; }
      if (k === 'ArrowRight') { e.preventDefault(); host.scrollBars && host.scrollBars(host.pageBars ? host.pageBars() : 40); return true; }
      if (k === 'ArrowUp') { e.preventDefault(); host.zoomChart && host.zoomChart(1); return true; }
      if (k === 'ArrowDown') { e.preventDefault(); host.zoomChart && host.zoomChart(-1); return true; }
      return false;
    }

    // Shift (no ctrl/alt)
    if (sh && (letter === 'b' || letter === 's' || letter === 't' || letter === 'x' || letter === 'a' || letter === 'j' || letter === 'l' || letter === 'f' || k === 'ArrowDown' || k === 'ArrowRight' || k === 'Tab' || k === ' ')) {
      if (letter === 'b') { e.preventDefault(); host.openTicket && host.openTicket(); host.marketOrder && host.marketOrder('long'); return true; }
      if (letter === 's') { e.preventDefault(); host.openTicket && host.openTicket(); host.marketOrder && host.marketOrder('short'); return true; }
      if (letter === 't') { e.preventDefault(); host.toggleTicket && host.toggleTicket(); return true; }
      if (letter === 'x') { e.preventDefault(); host.flatten && host.flatten(); return true; }
      if (letter === 'a') { e.preventDefault(); host.openAnalytics && host.openAnalytics(); return true; }
      if (letter === 'j') { e.preventDefault(); host.journalLast && host.journalLast(); return true; }
      if (letter === 'l') { e.preventDefault(); host.toggleLayout && host.toggleLayout(); return true; }
      if (letter === 'f') { e.preventDefault(); host.fullscreen && host.fullscreen(); return true; }
      if (k === 'ArrowDown') {
        e.preventDefault();
        if (host.isLive && host.isLive()) return true;
        if (host.setPlaying) host.setPlaying(!(host.isPlaying && host.isPlaying()));
        return true;
      }
      if (k === 'ArrowRight') {
        e.preventDefault();
        if (host.isLive && host.isLive()) return true;
        if (host.hasSelection && host.hasSelection()) { host.nudgeSel && host.nudgeSel(10, 0); return true; }
        host.step && host.step();
        return true;
      }
      if (k === 'Tab') { e.preventDefault(); cycle(-1); return true; }
      if (k === ' ') { e.preventDefault(); host.cycleWatch && host.cycleWatch(-1); return true; }
    }

    if (k === 'Tab') { e.preventDefault(); cycle(1); return true; }
    if (k === 'Delete' || k === 'Backspace') {
      if (host.hasSelection && host.hasSelection()) { e.preventDefault(); host.deleteSelected && host.deleteSelected(); }
      return true;
    }
    if (k === 'Home') { e.preventDefault(); host.jumpHome && host.jumpHome(); return true; }
    if (k === 'End') { e.preventDefault(); host.jumpEnd && host.jumpEnd(); return true; }
    if (k === '+' || k === '=') { e.preventDefault(); host.zoomChart && host.zoomChart(1); return true; }
    if (k === '-' || k === '_') { e.preventDefault(); host.zoomChart && host.zoomChart(-1); return true; }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      const dx = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0;
      const dy = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
      if (host.hasSelection && host.hasSelection()) { e.preventDefault(); host.nudgeSel && host.nudgeSel(dx, dy); return true; }
      if (dx) { e.preventDefault(); host.scrollBars && host.scrollBars(dx); return true; }
      if (host.watchlistFocused && host.watchlistFocused()) { e.preventDefault(); host.cycleWatch && host.cycleWatch(dy > 0 ? 1 : -1); return true; }
      return false;
    }
    if (k === ' ') {
      if (host.watchlistFocused && host.watchlistFocused()) { e.preventDefault(); host.cycleWatch && host.cycleWatch(1); return true; }
      return false;
    }
    if (k === '?') { e.preventDefault(); openHelp(); return true; }
    if (k === '/') { e.preventDefault(); host.openIndicators && host.openIndicators(); return true; }
    if (k === '.') { e.preventDefault(); host.openLayoutMenu && host.openLayoutMenu(); return true; }
    if (letter === ',' && !sh) { e.preventDefault(); openInterval(host.tfName ? host.tfName(host.settings && host.settings().tf) : '', true); return true; }
    if (/^[0-9]$/.test(letter) && !sh) { e.preventDefault(); openInterval(letter, false); return true; }
    if (k.length === 1 && /[a-zA-Z]/.test(k) && !mod && !alt) {
      e.preventDefault();
      host.openSearch && host.openSearch(k);
      return true;
    }
    return false;
  }

  function cycle(dir) {
    const multi = host.layoutMode && host.layoutMode() && host.layoutMode() !== '1';
    if (multi && host.cyclePane && host.cyclePane(dir)) return;
    if (host.cycleWatch) host.cycleWatch(dir);
  }

  function bind(h) {
    host = h;
    if (typeof document === 'undefined') return;
    if (!document.getElementById('tfBox')) {
      const box = document.createElement('div');
      box.id = 'tfBox'; box.hidden = true;
      box.innerHTML = '<div class="tfbox-card"><div class="tfbox-title">Change interval <i data-icon="info" data-size="16"></i></div>'
        + '<input id="tfBoxIn" type="text" autocomplete="off" spellcheck="false" aria-label="Change interval">'
        + '<div id="tfBoxHint" class="tfbox-hint"></div></div>';
      document.body.appendChild(box);
      if (typeof window !== "undefined" && window.Icons && window.Icons.hydrate) window.Icons.hydrate(box);
      const inp = document.getElementById('tfBoxIn');
      inp.addEventListener('input', syncHint);
      inp.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); applyInterval(); }
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeInterval(); }
      });
      box.addEventListener('click', ev => { if (ev.target === box) closeInterval(); });
    }
    if (!document._hkBound) {
      document._hkBound = 1;
      document.addEventListener('keydown', ev => { handle(ev); }, true);
    }
  }

  function counts() {
    const out = { implemented: 0, partial: 0, n_a: 0, app: 0, total: CATALOG.length };
    for (const r of CATALOG) {
      if (r.status === 'implemented') out.implemented++;
      else if (r.status === 'partial') out.partial++;
      else if (r.status === 'n/a') out.n_a++;
      else if (r.status === 'app') out.app++;
    }
    return out;
  }

  return {
    parseIntervalInput, eventKey, CATALOG, counts, bind, handle,
    openInterval, closeInterval, applyInterval, openHelp, closeHelp, openQuick, closeQuick, isMac, kbd,
  };
});
