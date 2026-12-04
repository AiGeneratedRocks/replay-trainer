// 9:16 session recap card (1080x1920 PNG) drawn on a canvas. Only offered after the session ends, when the date is revealed.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Recap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = 1080, H = 1920, UP = '#089981', DN = '#f23645', TX = '#e6e9f0', MUT = '#8a93a6', BG0 = '#0b0e15', BG1 = '#151a26';
  const money = v => (v < 0 ? '-' : v > 0 ? '+' : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // d = { sym, name, date, label, net, totalR, eq:[[t,v]], base, winRate, pf, maxDD, maxDDPct, trades, gross, fees }
  function draw(canvas, d) {
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext('2d'), col = d.net >= 0 ? UP : DN, font = (w, s) => `${w} ${s}px Inter, "Trebuchet MS", system-ui, sans-serif`;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#121828'); g.addColorStop(1, BG0); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const glow = c.createRadialGradient(W / 2, 640, 40, W / 2, 640, 700); glow.addColorStop(0, col + '33'); glow.addColorStop(1, 'transparent'); c.fillStyle = glow; c.fillRect(0, 0, W, H);
    c.textAlign = 'left'; c.fillStyle = MUT; c.font = font(600, 34); c.fillText('SESSION RECAP', 90, 150);
    c.fillStyle = TX; c.font = font(800, 84); c.fillText(d.sym || '', 90, 250);
    c.fillStyle = MUT; c.font = font(500, 38); c.fillText(d.name || '', 90, 308);
    c.fillStyle = TX; c.font = font(600, 40); c.fillText(d.date || '', 90, 380);
    if (d.label) { c.fillStyle = MUT; c.font = font(500, 32); c.fillText(d.label, 90, 428); }
    c.textAlign = 'center'; c.fillStyle = MUT; c.font = font(600, 34); c.fillText('NET P&L', W / 2, 560);
    c.fillStyle = col; c.font = font(800, 150); c.fillText(money(d.net || 0), W / 2, 715);
    c.fillStyle = TX; c.font = font(700, 56); c.fillText(d.totalR == null ? '— R' : (d.totalR >= 0 ? '+' : '') + d.totalR.toFixed(2) + ' R', W / 2, 800);
    // equity sparkline
    const x0 = 90, y0 = 880, w = W - 180, h = 360; c.fillStyle = BG1; rr(c, x0, y0, w, h, 28); c.fill();
    const pts = (d.eq || []).filter(p => isFinite(p[1]));
    if (pts.length > 1) {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]).concat([d.base]), a = Math.min(...xs), b = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo || 1) * 0.15;
      const X = t => x0 + 30 + (t - a) / (b - a || 1) * (w - 60), Y = v => y0 + 30 + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (h - 60);
      c.setLineDash([10, 10]); c.strokeStyle = '#3a4766'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0 + 30, Y(d.base)); c.lineTo(x0 + w - 30, Y(d.base)); c.stroke(); c.setLineDash([]);
      c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1])));
      const fill = c.createLinearGradient(0, y0, 0, y0 + h); fill.addColorStop(0, col + '55'); fill.addColorStop(1, col + '00');
      c.save(); c.lineTo(X(b), y0 + h - 30); c.lineTo(X(a), y0 + h - 30); c.closePath(); c.fillStyle = fill; c.fill(); c.restore();
      c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.strokeStyle = col; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke();
    } else { c.fillStyle = MUT; c.font = font(500, 34); c.fillText('No equity curve', W / 2, y0 + h / 2); }
    // stats grid
    const stats = [['Win rate', d.trades ? Math.round(d.winRate * 100) + '%' : '—'], ['Profit factor', d.pf == null ? '—' : isFinite(d.pf) ? d.pf.toFixed(2) : '∞'],
      ['Max drawdown', '$' + (d.maxDD || 0).toFixed(2) + (d.maxDDPct >= 0.001 ? ` (${(d.maxDDPct * 100).toFixed(1)}%)` : '')], ['Trades', String(d.trades || 0)]];
    stats.forEach(([k, v], i) => { const cx = x0 + (i % 2) * (w / 2 + 10), cy = 1300 + Math.floor(i / 2) * 190, cw = w / 2 - 10;
      c.fillStyle = BG1; rr(c, cx, cy, cw, 170, 24); c.fill(); c.textAlign = 'left'; c.fillStyle = MUT; c.font = font(600, 30); c.fillText(k.toUpperCase(), cx + 36, cy + 62);
      c.fillStyle = k === 'Max drawdown' && d.maxDD ? DN : TX; c.font = font(700, v.length > 12 ? 44 : 56); c.fillText(v, cx + 36, cy + 135); });
    if (d.gross != null) { c.textAlign = 'center'; c.fillStyle = MUT; c.font = font(500, 32); c.fillText(`Gross ${money(d.gross)} · costs ${money(-(d.fees || 0))}`, W / 2, 1720); }
    c.textAlign = 'center'; c.fillStyle = '#5b6478'; c.font = font(600, 30); c.fillText('replaytrainer.app', W / 2, 1830);
    return canvas;
  }
  return { W, H, draw, money };
});
