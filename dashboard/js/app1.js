dash.calc('state_tot', {
  inputs: ['districts'],
  title: 'Andhra Pradesh totals',
  description: 'Sum of the 28 districts; average per seat = population / 266, limits = average ±10%.',
  fn: (districts) => {
    const pop = d3.sum(districts, (d) => +d.pop);
    return [{pop, seats: d3.sum(districts, (d) => +d.seats), sc_seats: d3.sum(districts, (d) => +d.sc_seats), st_seats: d3.sum(districts, (d) => +d.st_seats),
      avg: Math.round(pop / 266), lo: Math.round(pop / 266 * 0.9), hi: Math.round(pop / 266 * 1.1)}];
  }
});
window.APS = window.APS || {level: 'state', district: null, plan: 'R1', ac: null, mandal: null, vid: null};
window.APX = (() => {
  const S = window.APS;
  const NAMES = ['crumbs', 'maptitle', 'map', 'legend', 'info', 'why', 'res', 'matrix', 'actable', 'actitle'];
  const rows = (id) => { const r = dash.data(id); return r.status === 'ok' && Array.isArray(r.data) ? r.data : null; };
  const geo = (id) => { const r = dash.data(id); if (r.status !== 'ok' || !r.data) return null;
    const g = r.data; if (g.features) return g; if (Array.isArray(g) && g[0] && g[0].features) return g[0]; return null; };
  const inr = (x) => { if (x == null || x === '' || isNaN(+x)) return '—'; const n = Math.round(+x); const neg = n < 0; let s = String(Math.abs(n));
    if (s.length > 3) { let head = s.slice(0, -3); const tail = s.slice(-3); const parts = []; while (head.length > 2) { parts.unshift(head.slice(-2)); head = head.slice(0, -2); } s = [head, ...parts, tail].filter(Boolean).join(','); }
    return (neg ? '-' : '') + s; };
  const pct = (x, sign) => (x == null || x === '' || isNaN(+x)) ? '—' : (sign && +x > 0 ? '+' : '') + (+x).toFixed(1) + '%';
  const enc = (v) => String(v).replace(/%/g, '%25').replace(/&/g, '%26').replace(/=/g, '%3D').replace(/,/g, '%2C');
  const where = (o) => Object.entries(o).map(([k, v]) => k + '=' + enc(v)).join('&');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const mark = (e, src, field, w, row) => { e.dataset.source = src; e.dataset.field = field; if (w) e.dataset.where = where(w); if (row != null) e.dataset.row = row; return e; };
  const stat = (label, text, src, field, w, row) => { const d = el('div', 'ap-stat'); d.append(el('div', 'ap-stat-l', label)); const v = el('div', 'ap-stat-v', text); if (src) mark(v, src, field, w, row); d.append(v); return d; };
  const color = (no) => { const C = dash.colors && dash.colors.length ? dash.colors : ['var(--cds-chart-muted)']; return C[(Math.abs(+no) - 1 + C.length * 100) % C.length]; };
  const opac = (no) => { const n = dash.colors ? dash.colors.length : 8; return Math.floor((+no - 1) / n) % 2 ? 0.32 : 0.62; };
  const distRow = (d) => (rows('districts') || []).find((r) => r.district === (d || S.district));
  const slug = () => { const r = distRow(); return r ? r.slug : null; };
  const vrows = () => slug() ? rows('villages_' + slug()) : null;
  const plansOf = (d) => (rows('plans') || []).filter((p) => p.district === (d || S.district));
  const planRow = () => plansOf().find((p) => p.plan === S.plan);
  const acRow = (no, plan) => (rows('acs') || []).find((a) => a.district === S.district && a.plan === (plan || S.plan) && +a.ac_no === +no);
  function syncTabs() {
    const have = new Set(S.district ? plansOf().map((p) => p.plan) : ['P0', 'R1']);
    document.querySelectorAll('#ap-plans .ap-tab').forEach((b) => { const on = b.dataset.plan === S.plan; b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.disabled = !have.has(b.dataset.plan); });
  }
  const redraw = () => { syncTabs(); NAMES.forEach((n) => dash.draw(n)); };
  const go = (p) => { Object.assign(S, p); if (S.district && !plansOf().some((q) => q.plan === S.plan)) S.plan = 'R1'; redraw(); };
  const openDistrict = (d) => go({level: 'district', district: d, ac: null, mandal: null, vid: null});
  return {S, rows, geo, inr, pct, el, mark, stat, color, opac, distRow, slug, vrows, plansOf, planRow, acRow, go, openDistrict, redraw, syncTabs, where};
})();
document.querySelectorAll('#ap-plans .ap-tab').forEach((b) => b.addEventListener('click', () => {
  const X = window.APX, S = X.S; const p = b.dataset.plan;
  if (S.level === 'ac') X.go({plan: p, level: 'district', ac: null});
  else X.go({plan: p});
}));
window.APX.syncTabs();
