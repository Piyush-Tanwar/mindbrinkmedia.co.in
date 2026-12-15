(() => {
const X = window.APX, S = X.S;
const head = (box, title, badge, cls) => { const h = X.el('h2', 'ap-h', title); if (badge) h.append(X.el('span', 'ap-badge ' + (cls || 'sc'), badge)); box.append(h); };
const para = (box, k, text, src, field, w) => { if (k) box.append(X.el('div', 'ap-k', k)); const p = X.el('p', 'ap-p', text); if (src) X.mark(p, src, field, w); box.append(p); };
const resBadge = (r) => r === 'SC' ? ['SC reserved', 'sc'] : r === 'ST' ? ['ST reserved', 'st'] : [null, null];

dash.draw('info', (box) => {
  box.replaceChildren();
  const T = dash.data('state_tot').data, D = X.rows('districts'), A = X.rows('acs'), M = X.rows('mandals'), MP = X.rows('mandal_plans');
  if (!D || !A || !M || !MP) { box.textContent = '—'; return; }
  if (S.level === 'state') {
    head(box, 'Andhra Pradesh');
    const t = T && T[0]; const g = X.el('div', 'ap-stats');
    g.append(X.stat('Population 2011', t ? X.inr(t.pop) : '—', 'state_tot', 'pop', null, 0), X.stat('Assembly seats', t ? X.inr(t.seats) : '—', 'state_tot', 'seats', null, 0),
      X.stat('Average per seat', t ? X.inr(t.avg) : '—', 'state_tot', 'avg', null, 0), X.stat('Allowed range', t ? X.inr(t.lo) + ' – ' + X.inr(t.hi) : '—'));
    box.append(g);
    para(box, 'How seats reach districts', 'Each district gets its population ÷ the state average, rounded so the total is 266. Click a district on the map or in the table.');
    const wrap = X.el('div', 'ap-tablewrap'), tb = X.el('table', 'ap-table'); tb.dataset.source = 'districts'; tb.dataset.rowKey = 'district';
    const hr = X.el('tr'); [['district', 'District'], ['pop', 'Population'], ['quota', 'Quota'], ['seats', 'Seats'], ['sc_seats', 'SC'], ['st_seats', 'ST'], ['plans', 'Plans']].forEach(([f, l]) => { const th = X.el('th', f === 'district' ? '' : 'ap-num', l); th.dataset.field = f; hr.append(th); });
    const th = X.el('thead'); th.append(hr); const bd = X.el('tbody');
    D.slice().sort((a, b) => +a.order - +b.order).forEach((d) => { const tr = X.el('tr'); tr.dataset.key = d.district;
      tr.append(X.el('td', '', d.district), X.el('td', 'ap-num', X.inr(d.pop)), X.el('td', 'ap-num', (+d.quota).toFixed(2)), X.el('td', 'ap-num', d.seats), X.el('td', 'ap-num', d.sc_seats), X.el('td', 'ap-num', d.st_seats), X.el('td', 'ap-num', d.plans));
      tr.addEventListener('click', () => { if (+d.plans > 0) X.openDistrict(d.district); }); bd.append(tr); });
    tb.append(th, bd); wrap.append(tb); box.append(wrap); return;
  }
  const d = X.distRow(), dw = {district: S.district};
  if (!d) { box.textContent = '—'; return; }
  const V = X.vrows();
  if (S.level === 'district') {
    head(box, S.district + ' district');
    const g = X.el('div', 'ap-stats');
    g.append(X.stat('Population 2011', X.inr(d.pop), 'districts', 'pop', dw), X.stat('Quota (pop ÷ average)', (+d.quota).toFixed(2), 'districts', 'quota', dw),
      X.stat('New seats', d.seats, 'districts', 'seats', dw), X.stat('State AC numbers from', d.first_no, 'districts', 'first_no', dw));
    box.append(g);
    const p = X.planRow();
    if (p && S.plan !== 'P0') { const g2 = X.el('div', 'ap-stats'); const w = {district: S.district, plan: S.plan};
      g2.append(X.stat('Largest deviation', X.pct(p.max_dev), 'plans', 'max_dev', w), X.stat('People with old AC', X.pct(p.keep_old), 'plans', 'keep_old', w), X.stat('Split mandals', p.n_splits, 'plans', 'n_splits', w)); box.append(g2);
      para(box, 'Split mandals in this plan', p.splits, 'plans', 'splits', w); }
    para(box, '', 'Click an AC on the map, or a row in the AC table below.');
    return;
  }
  if (S.level === 'ac') {
    const a = X.acRow(S.ac); if (!a) { box.textContent = 'This AC is not in the selected plan.'; return; }
    const w = {district: S.district, plan: S.plan, ac_no: a.ac_no}; const [b, c] = resBadge(a.reservation);
    head(box, 'AC ' + a.ac_no + ' — ' + a.ac_name, b, c);
    const g = X.el('div', 'ap-stats');
    g.append(X.stat('State AC no.', a.state_no, 'acs', 'state_no', w), X.stat('Population', X.inr(a.pop), 'acs', 'pop', w), X.stat('vs average', X.pct(a.dev, true), 'acs', 'dev', w),
      X.stat('SC share', X.pct(a.sc_pct), 'acs', 'sc_pct', w), X.stat('ST share', X.pct(a.st_pct), 'acs', 'st_pct', w), X.stat('Villages', a.villages, 'acs', 'villages', w));
    box.append(g);
    para(box, 'Mandals', a.mandals, 'acs', 'mandals', w);
    para(box, 'Comes from these 2008 ACs', a.old_mix, 'acs', 'old_mix', w);
    para(box, 'Why it is drawn this way', a.reason, 'acs', 'reason', w);
    para(box, '', 'Click a village on the map to open its mandal.');
    return;
  }
  const m = M.find((r) => r.district === S.district && r.mandal === S.mandal), mp = MP.find((r) => r.district === S.district && r.plan === S.plan && r.mandal === S.mandal);
  if (S.level === 'mandal' && m) {
    const w = {district: S.district, mandal: m.mandal};
    head(box, m.mandal + ' mandal', mp && mp.status === 'Split' ? 'split' : '');
    const g = X.el('div', 'ap-stats');
    g.append(X.stat('Population', X.inr(m.pop), 'mandals', 'pop', w), X.stat('SC', X.inr(m.sc), 'mandals', 'sc', w), X.stat('ST', X.inr(m.st), 'mandals', 'st', w), X.stat('Villages', m.villages, 'mandals', 'villages', w));
    box.append(g);
    para(box, 'HQ', m.hq, 'mandals', 'hq', w);
    para(box, '2008 AC', m.old_ac, 'mandals', 'old_ac', w);
    if (mp) { const w2 = {district: S.district, plan: S.plan, mandal: m.mandal}; para(box, 'In this plan', mp.detail, 'mandal_plans', 'detail', w2); if (mp.reason) para(box, 'Why', mp.reason, 'mandal_plans', 'reason', w2); }
    para(box, '', 'Click a village on the map to see it.');
    return;
  }
  const v = (V || []).find((r) => r.vid === S.vid);
  if (v) {
    const src = 'villages_' + X.slug(), w = {vid: v.vid}; const a = X.acRow(v[S.plan]);
    head(box, v.village + (v.type === 'Town' ? ' (town)' : ''));
    if (v.part) para(box, '', v.part, src, 'part', w);
    const g = X.el('div', 'ap-stats');
    g.append(X.stat('Population', X.inr(v.pop), src, 'pop', w), X.stat('SC', X.inr(v.sc), src, 'sc', w), X.stat('ST', X.inr(v.st), src, 'st', w));
    box.append(g);
    para(box, 'Mandal', v.mandal, src, 'mandal', w);
    para(box, '2008 AC', v.old_ac, src, 'old_ac', w);
    para(box, 'AC in this plan', a ? 'AC ' + a.ac_no + ' ' + a.ac_name + (a.reservation ? ' (' + a.reservation + ')' : '') : '—');
    if (S.plan !== 'P0') para(box, 'How it got there', +v['moved_' + S.plan] === 1 ? 'Moved with the border part of ' + v.mandal + ' mandal: it is among the villages nearest the neighbouring AC, taken under the split rule.' : (mp && mp.status === 'Split' ? 'Stays with the main part of ' + v.mandal + ' mandal.' : 'Stays with ' + v.mandal + ' mandal, which is whole in this AC.'));
    return;
  }
  box.textContent = '—';
});

dash.draw('why', (box) => {
  box.replaceChildren();
  if (S.level === 'state') { para(box, '', 'Each district is drawn separately: whole mandals first, the fewest possible split mandals, every AC within ±10% and in one piece. Open a district to see its top plans and why each one ranks where it does.'); return; }
  const p = X.planRow(), Sr = (X.rows('search') || []).find((r) => r.district === S.district);
  if (!p) { box.textContent = '—'; return; }
  const w = {district: S.district, plan: S.plan};
  para(box, '', p.why, 'plans', 'why', w);
  if (S.plan === 'P0') return;
  if (Sr) { const sw = {district: S.district}; const pp = X.el('p', 'ap-p');
    pp.append(document.createTextNode('Mandals bigger than one AC: '), X.mark(X.el('b', '', Sr.big_mandals), 'search', 'big_mandals', sw),
      document.createTextNode('. Each bar shows how far this plan is from the district’s best plan on that criterion (shorter is better):')); box.append(pp); }
  const bars = X.el('div', 'ap-bars');
  [['s_dev', 'Population balance'], ['s_comp', 'Compactness'], ['s_old', 'Old AC kept'], ['s_moved', 'People moved']].forEach(([f, l]) => {
    const r = X.el('div', 'ap-bar'); const t = X.el('div', 'ap-bar-t'); const fl = X.el('div', 'ap-bar-f');
    fl.style.width = Math.max(2, +p[f] * 100) + '%'; fl.style.background = dash.colors && dash.colors[0] ? dash.colors[0] : 'var(--color-fg)'; t.append(fl);
    r.append(X.el('div', '', l), t, X.mark(X.el('div', 'ap-num', (+p[f]).toFixed(2)), 'plans', f, w)); bars.append(r); });
  box.append(bars);
  const tot = X.el('p', 'ap-p'); tot.append(document.createTextNode('Total score '), X.mark(X.el('b', '', (+p.score).toFixed(2)), 'plans', 'score', w), document.createTextNode(' (0 = best on all four). Plans with fewer split mandals always rank first.')); box.append(tot);
});

dash.draw('res', (box) => {
  box.replaceChildren();
  const D = X.rows('districts'), A = X.rows('acs'), T = dash.data('state_tot').data;
  if (!D || !A) { box.textContent = '—'; return; }
  if (S.level === 'state') {
    const t = T && T[0]; const g = X.el('div', 'ap-stats');
    g.append(X.stat('SC seats', t ? t.sc_seats : '—', 'state_tot', 'sc_seats', null, 0), X.stat('ST seats', t ? t.st_seats : '—', 'state_tot', 'st_seats', null, 0)); box.append(g);
    para(box, 'SC', 'Each district gets its share of the 45 SC seats (district SC population ÷ state SC population × 45, rounded to total 45); inside the district they go to the ACs with the highest SC share.');
    para(box, 'ST', 'The 15 ST seats go to the 15 ACs with the highest ST share in the whole state (Rank 1 plans), as in 2008, when ST seats were given to tribal-majority areas. ST seats in Rank 1:');
    const st = A.filter((a) => a.plan === 'R1' && a.reservation === 'ST').sort((a, b) => +a.state_no - +b.state_no);
    const ul = X.el('p', 'ap-p'); st.forEach((a, i) => { if (i) ul.append(document.createTextNode(', ')); ul.append(X.mark(X.el('span', '', a.ac_name + ' ' + X.pct(a.st_pct)), 'acs', 'st_pct', {district: a.district, plan: 'R1', ac_no: a.ac_no})); });
    box.append(ul); return;
  }
  const d = X.distRow(), dw = {district: S.district}; if (!d) { box.textContent = '—'; return; }
  const g = X.el('div', 'ap-stats');
  g.append(X.stat('SC share of 45', (+d.sc_quota).toFixed(2), 'districts', 'sc_quota', dw), X.stat('SC seats', d.sc_seats, 'districts', 'sc_seats', dw),
    X.stat('ST share of 15', (+d.st_quota).toFixed(2), 'districts', 'st_quota', dw), X.stat('ST seats', d.st_seats, 'districts', 'st_seats', dw));
  box.append(g);
  const mine = A.filter((a) => a.district === S.district && a.plan === S.plan);
  const list = (r) => mine.filter((a) => a.reservation === r);
  [['SC', 'sc_pct', 'highest SC share in the district'], ['ST', 'st_pct', 'among the 15 highest ST shares in the state']].forEach(([r, f, why]) => {
    const L = list(r); if (!L.length) return;
    const pp = X.el('p', 'ap-p'); pp.append(document.createTextNode(r + ' seats (' + why + '): '));
    L.forEach((a, i) => { if (i) pp.append(document.createTextNode(', ')); pp.append(X.el('b', '', a.ac_no + '. ' + a.ac_name + ' '), X.mark(X.el('span', '', X.pct(a[f])), 'acs', f, {district: S.district, plan: S.plan, ac_no: a.ac_no})); });
    box.append(pp); });
  if (!list('ST').length && S.plan !== 'P0') para(box, '', 'No AC here ranks among the 15 highest ST shares in the state, so no ST seat (by population share alone the district would get ' + (+d.st_quota).toFixed(2) + ' of one).');
});

dash.draw('matrix', (tb) => {
  tb.replaceChildren();
  const P = X.rows('plans'); if (!P) return;
  const n = (v, f) => v == null || v === '' ? '—' : f(v);
  const rowsP = S.district && S.level !== 'state' ? X.plansOf() : P.filter((p) => p.plan === 'R1');
  rowsP.forEach((p) => { const tr = X.el('tr', S.level !== 'state' && p.plan === S.plan ? 'is-on' : ''); tr.dataset.key = p.district + ',' + p.plan;
    tr.append(X.el('td', '', p.district), X.el('td', '', p.label), X.el('td', '', p.splits), X.el('td', 'ap-num', n(p.max_dev, (v) => (+v).toFixed(1))), X.el('td', 'ap-num', n(p.mean_dev, (v) => (+v).toFixed(1))),
      X.el('td', 'ap-num', n(p.compact_km, (v) => (+v).toFixed(2))), X.el('td', 'ap-num', n(p.keep_old, (v) => (+v).toFixed(1))), X.el('td', 'ap-num', X.inr(p.people_moved)),
      X.el('td', 'ap-num', n(p.score, (v) => (+v).toFixed(2))), X.el('td', '', p.sc_acs || ''), X.el('td', '', p.st_acs || ''));
    tr.addEventListener('click', () => X.go({district: p.district, plan: p.plan, level: S.level === 'state' || S.level === 'ac' || S.district !== p.district ? 'district' : S.level, ac: null}));
    tb.append(tr); });
});

dash.draw('actitle', (h) => { const p = X.planRow();
  h.textContent = S.level === 'state' ? 'All 266 ACs — Rank 1 plan of every district, numbered north to south' : 'ACs in ' + (p ? p.label : 'the selected plan') + ' — ' + S.district; });

dash.draw('actable', (tb) => {
  tb.replaceChildren();
  const A = X.rows('acs'); if (!A) return;
  const L = S.level === 'state' ? A.filter((a) => a.plan === 'R1').sort((a, b) => +a.state_no - +b.state_no)
                                : A.filter((a) => a.district === S.district && a.plan === S.plan).sort((a, b) => +a.ac_no - +b.ac_no);
  L.forEach((a) => {
    const tr = X.el('tr', S.level !== 'state' && +a.ac_no === +S.ac ? 'is-on' : ''); tr.dataset.key = [a.district, a.plan, a.ac_no].join(',');
    tr.append(X.el('td', 'ap-num', a.state_no), X.el('td', '', a.district), X.el('td', 'ap-num', a.ac_no), X.el('td', '', a.ac_name), X.el('td', '', a.reservation || ''), X.el('td', 'ap-num', X.inr(a.pop)), X.el('td', 'ap-num', X.pct(a.dev, true)),
      X.el('td', 'ap-num', X.pct(a.sc_pct)), X.el('td', 'ap-num', X.pct(a.st_pct)), X.el('td', 'ap-num', a.villages), X.el('td', '', a.mandals), X.el('td', '', a.old_mix));
    tr.addEventListener('click', () => X.go({level: 'ac', district: a.district, plan: a.plan, ac: +a.ac_no, mandal: null, vid: null}));
    tb.append(tr); });
});
})();
