// Beta feedback / bug reporter. Loaded before app.js so it can keep the last 20 console errors.
// Sends to RT_FEEDBACK.FEEDBACK_WEBHOOK_URL (data-config.js): a Discord webhook URL, or a Telegram Bot API
// sendMessage URL (https://api.telegram.org/bot<token>/sendMessage) + TELEGRAM_CHAT_ID. Nothing set = the JSON downloads.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Feedback = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = (typeof window !== 'undefined' && window.RT_BUILD) || '2026.12.03-stage1';
  const CATEGORIES = ['Bug', 'Data Issue', 'Feature Request', 'UX Friction'];
  const errors = [];
  const keep = msg => { errors.push({ t: new Date().toISOString(), msg: String(msg).slice(0, 500) }); if (errors.length > 20) errors.shift(); };
  if (typeof window !== 'undefined') {
    window.addEventListener('error', e => keep((e.message || 'error') + (e.filename ? ` @ ${e.filename.split('/').pop()}:${e.lineno}` : '')));
    window.addEventListener('unhandledrejection', e => keep('unhandled: ' + (e.reason && e.reason.message || e.reason)));
    const ce = console.error.bind(console);
    console.error = function () { try { keep([].map.call(arguments, a => a && a.message ? a.message : typeof a === 'string' ? a : JSON.stringify(a)).join(' ')); } catch (e) {} return ce.apply(null, arguments); };
  }
  // non-reversible short id: the real session id contains the start time, which would reveal the date
  function hideId(id) {
    if (!id) return null;
    let h = 0x811c9dc5; for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return 's-' + h.toString(36);
  }
  function kindOf(url) {
    if (!url) return 'download';
    if (/discord(app)?\.com\/api\/webhooks\//.test(url)) return 'discord';
    if (/api\.telegram\.org\/bot[^/]+\/sendMessage/.test(url)) return 'telegram';
    return 'json';
  }
  function report(form, ctx) {
    ctx = ctx || {};
    return {
      category: CATEGORIES.includes(form.category) ? form.category : 'Bug', message: String(form.message || '').trim().slice(0, 1500),
      rating: form.rating >= 1 && form.rating <= 5 ? Math.round(form.rating) : null,
      app: { version: VERSION, ui: ctx.ui || null }, symbol: ctx.symbol || null, session: hideId(ctx.sessionId), timeframe: ctx.timeframe != null ? String(ctx.timeframe) : null,
      device: ctx.device || null, errors: (ctx.errors || errors).slice(-20), sentAt: new Date().toISOString(),
    };
  }
  const stars = r => r ? '★'.repeat(r) + '☆'.repeat(5 - r) : 'no rating';
  function summaryText(r) {
    const d = r.device || {};
    return `[${r.category}] ${stars(r.rating)}\n${r.message || '(no message)'}\n\nv${r.app.version} · ${r.symbol || 'no symbol'} · ${r.timeframe || '-'} · session ${r.session || '-'}\n${d.w || '?'}x${d.h || '?'} @${d.dpr || 1} ${d.mobile ? 'mobile' : 'desktop'} · ${d.ua || ''}`;
  }
  // request body for each target
  function payload(kind, r, cfg) {
    cfg = cfg || {};
    if (kind === 'discord') {
      const errs = r.errors.length ? r.errors.map(e => e.msg).join('\n').slice(0, 900) : 'none';
      return { username: 'Replay Trainer beta', content: `**${r.category}** ${stars(r.rating)}`.slice(0, 2000),
        embeds: [{ title: r.category, description: (r.message || '(no message)').slice(0, 4000), color: r.category === 'Bug' ? 0xf23645 : r.category === 'Data Issue' ? 0xf0b44c : 0x4c8dff,
          fields: [{ name: 'Symbol', value: r.symbol || '-', inline: true }, { name: 'Timeframe', value: r.timeframe || '-', inline: true }, { name: 'Session', value: r.session || '-', inline: true },
            { name: 'App', value: r.app.version, inline: true }, { name: 'Device', value: `${(r.device || {}).w}x${(r.device || {}).h} ${(r.device || {}).mobile ? 'mobile' : 'desktop'}`, inline: true },
            { name: `Console errors (${r.errors.length})`, value: '```' + errs + '```' }], timestamp: r.sentAt }] };
    }
    if (kind === 'telegram') {
      const errs = r.errors.length ? '\n\nErrors:\n' + r.errors.map(e => '- ' + e.msg).join('\n') : '';
      return { chat_id: cfg.TELEGRAM_CHAT_ID, text: (summaryText(r) + errs).slice(0, 4000), disable_web_page_preview: true };
    }
    return r;
  }
  function download(r, doc) {
    doc = doc || document;
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }), a = doc.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `replay-feedback-${r.sentAt.replace(/[:.]/g, '-')}.json`; doc.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  // returns 'sent' | 'downloaded'
  async function send(r, cfg, fetchFn) {
    cfg = cfg || {}; fetchFn = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
    const url = cfg.FEEDBACK_WEBHOOK_URL || '', kind = kindOf(url);
    if (kind === 'download' || !fetchFn || (kind === 'telegram' && !cfg.TELEGRAM_CHAT_ID)) { download(r); return 'downloaded'; }
    try {
      const res = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload(kind, r, cfg)) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return 'sent';
    } catch (e) { download(r); return 'downloaded'; }
  }
  return { VERSION, CATEGORIES, errors, hideId, kindOf, report, payload, summaryText, send, download };
});
