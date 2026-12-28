/* Caste support: the user sets each caste's YSRCP / Alliance / others split (as a range), for the whole state,
   a district or one present (2008) constituency. Every plan is then worked out village by village. */
(() => {
if (!AP.guard()) return;
AP.nav('support.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, VC, STATE;
const S = {plan: 'R1', dist: '', scope: 'state', all: false, sel: null};
const GEO = {};
const KEY = 'ap-caste-support-v1';
const DEF = [40, 50, 5]; // YSRCP from %, YSRCP to %, others % (placeholders until the user sets them)
let SET = load();
function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.state) return s; } catch (e) {} return {state: {}, dist: {}, ac: {}}; }
function store() { try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) {} }

Promise.all(['meta', 'acs', 'builder', 'vplans', 'vcaste'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json')]))
  .then(([m, a, b, vp, vc, st]) => { M = m; ACS = a; B = b; VP = vp; VC = vc; STATE = st; prep(); draw(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

let NG, NV, CP, GKEY, GROUPS, OLD, VY, VA, VYL, VYH, VPOP;
function prep() {
  NG = M.castes.length; NV = B.v.length;
  CP = new Float32Array(NV * NG); VPOP = new Float64Array(NV);
  for (let i = 0; i < NV; i++) { const row = VC.rows[VC.v[i]], p = B.v[i][5]; let t = 0; for (let g = 0; g < NG; g++) { const x = p * row[g] / 1000; CP[i * NG + g] = x; t += x; } VPOP[i] = t; }
  // villages that share a district and a present seat share the same support values
  GKEY = new Array(NV); GROUPS = new Map();
  for (let i = 0; i < NV; i++) { const k = B.v[i][1] + '|' + B.v[i][4]; GKEY[i] = k; if (!GROUPS.has(k)) GROUPS.set(k, {d: B.D[B.v[i][1]], a: B.v[i][4]}); }
  OLD = {}; ACS.P0.forEach((r) => OLD[r[0]] = r);
  VY = new Float64Array(NV); VA = new Float64Array(NV); VYL = new Float64Array(NV); VYH = new Float64Array(NV);
}
// support for caste g in district d, present seat a: the most local value set wins
const eff = (g, d, a) => (SET.ac[a] && SET.ac[a][g]) || (SET.dist[d] && SET.dist[d][g]) || SET.state[g] || DEF;
const where = (g, d, a) => SET.ac[a] && SET.ac[a][g] ? 'AC' : SET.dist[d] && SET.dist[d][g] ? 'district' : SET.state[g] ? 'state' : 'default';
// votes per village (in people): YSRCP at the low end, middle and high end; Alliance in the middle
function compute() {
  const coef = new Map();
  GROUPS.forEach((o, k) => { const lo = new Float64Array(NG), hi = new Float64Array(NG), al = new Float64Array(NG);
    for (let g = 0; g < NG; g++) { const [a, b, c] = eff(g, o.d, o.a); lo[g] = a / 100; hi[g] = b / 100; al[g] = (100 - (a + b) / 2 - c) / 100; } coef.set(k, {lo, hi, al}); });
  for (let i = 0; i < NV; i++) { const c = coef.get(GKEY[i]); let yl = 0, yh = 0, al = 0; const o = i * NG;
    for (let g = 0; g < NG; g++) { const x = CP[o + g]; yl += x * c.lo[g]; yh += x * c.hi[g]; al += x * c.al[g]; }
    VYL[i] = yl; VYH[i] = yh; VY[i] = (yl + yh) / 2; VA[i] = al; }
}
// a seat: shares in %, and the margin class at the low end, middle and high end
function seatRes(Y, YL, YH, A, P) {
  if (!P) return null; const y = 100 * Y / P, a = 100 * A / P;
  const oth = Math.max(0, 100 - y - a); // others' share stays the same in all three cases
  const L = (yy) => yy - (100 - yy - oth);
  const yl = 100 * YL / P, yh = 100 * YH / P, ml = L(yl), mm = L(y), mh = L(yh);
  return {y, a, o: oth, yl, yh, al: 100 - yl - oth, ah: 100 - yh - oth, lead: mm, lo: ml, hi: mh, c: AP.mcat(mm), cl: AP.mcat(ml), ch: AP.mcat(mh)};
}
const DIXc = {}; const dix = (d) => DIXc[d] || (DIXc[d] = B.v.map((v, i) => B.D[v[1]] === d ? i : -1).filter((i) => i >= 0));
const ALL = () => DIXc.__all || (DIXc.__all = B.v.map((_, i) => i));
function seats(plan, idx) {
  const m = new Map(), vp = VP[plan];
  idx.forEach((i) => { const k = vp[i]; let s = m.get(k); if (!s) { s = {Y: 0, YL: 0, YH: 0, A: 0, P: 0}; m.set(k, s); } s.Y += VY[i]; s.YL += VYL[i]; s.YH += VYH[i]; s.A += VA[i]; s.P += VPOP[i]; });
  const out = new Map(); m.forEach((s, k) => out.set(k, seatRes(s.Y, s.YL, s.YH, s.A, s.P))); return out;
}
const counts = (L, f = 'c') => { const c = {S: 0, E: 0, W: 0, V: 0}; L.forEach((x) => { if (x) c[x[f]]++; }); return c; };
const wins = (L, f) => L.filter((x) => x && x[f] >= 0).length;
const chip = (c, t) => `<span class="mchip" style="background:${AP.mColor(c)}">${t}</span>`;
const CN = {S: 'strong', E: 'edge', W: 'weak', V: 'very weak'};

// ---------- page ----------
function scopeArea() { return S.scope === 'state' ? ALL() : S.scope.startsWith('d:') ? dix(S.scope.slice(2)) : ALL().filter((i) => B.v[i][4] === +S.scope.slice(2)); }
function scopeName() { return S.scope === 'state' ? 'Whole state (starting values)' : S.scope.startsWith('d:') ? S.scope.slice(2) + ' district' : `Present AC ${S.scope.slice(2)}. ${OLD[+S.scope.slice(2)] ? OLD[+S.scope.slice(2)][1] : ''}`; }
function scopeSet() { if (S.scope === 'state') return SET.state; const k = S.scope.slice(2), T0 = S.scope.startsWith('d:') ? SET.dist : SET.ac; return T0[k] || (T0[k] = {}); }
function scopeVal(g) {
  if (S.scope === 'state') return [SET.state[g] || DEF, SET.state[g] ? 'state' : 'default'];
  const ix = scopeArea(); if (!ix.length) return [DEF, 'default'];
  const i = ix[0]; const d = B.D[B.v[i][1]], a = S.scope.startsWith('a:') ? +S.scope.slice(2) : -1;
  if (S.scope.startsWith('d:')) return [(SET.dist[d] && SET.dist[d][g]) || SET.state[g] || DEF, SET.dist[d] && SET.dist[d][g] ? 'district' : SET.state[g] ? 'state' : 'default'];
  return [eff(g, d, a), where(g, d, a)];
}
function draw() {
  $('view').innerHTML = `
  <section class="sec" style="margin-top:0"><h2>1. Support by caste</h2>
  <div class="bar"><label class="fld"><span>Set values for</span><select id="scope"></select></label>
  <div class="fld"><span>Saved in this browser</span><div class="seg"><button id="exp">Export</button><button id="imp">Import</button><button id="rst">Clear all</button></div></div>
  <input type="file" id="impf" accept="application/json,.json" style="display:none"></div>
  <p class="note">For each caste, give the share that votes YSRCP as a range (from – to) and the share that votes for other parties; the rest votes for the Alliance. Values set for a present constituency override its district, and district values override the whole state. Castes not set anywhere use ${DEF[0]}–${DEF[1]}% YSRCP and ${DEF[2]}% others: these are only starting values, replace them with your own.</p>
  <div class="tbl" id="edw"></div></section>
  <section class="sec"><h2>2. Result for every plan</h2>
  <div class="bar"><label class="fld"><span>Plan</span><select id="plan">${M.plans.map((p) => `<option value="${p.key}">${esc(p.label)}</option>`).join('')}</select></label>
  <label class="fld"><span>District</span><select id="dist"><option value="">Whole state</option>${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label></div>
  <div class="legend">${AP.mLegend()}</div>
  <p class="note">Middle = the middle of every range. Low / high = every caste at the bottom / top of its YSRCP range. Lead = YSRCP's estimated share minus the Alliance's.</p>
  <div class="tbl" style="max-height:none" id="cmpw"></div>
  <div id="distw"></div></section>
  <section class="sec"><h2 id="mh">3. Seats</h2>
  <div class="grid2"><div><svg class="map" id="map" role="img" aria-label="Map of seats by estimated YSRCP margin"></svg><div class="legend">${AP.MCAT.map(([k, t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}<span class="note">middle of the ranges</span></div></div>
  <div class="card" id="det"><p class="note">Click a seat on the map or in the table.</p></div></div>
  <div class="tbl" style="margin-top:14px"><table id="tbl"></table></div>
  <p class="note"><button class="btn" id="dl" style="min-height:32px">Download CSV</button></p></section>`;
  // scope list: state, districts, present seats grouped by district
  const byD = {}; ACS.P0.forEach((r) => (byD[r[3]] = byD[r[3]] || []).push(r));
  $('scope').innerHTML = `<option value="state">Whole state (starting values)</option><optgroup label="District">${M.districts.map((d) => `<option value="d:${esc(d.name)}">${esc(d.name)}</option>`).join('')}</optgroup>` +
    M.districts.map((d) => byD[d.name] ? `<optgroup label="Present seats · ${esc(d.name)}">${byD[d.name].map((r) => `<option value="a:${r[0]}">AC ${r[0]}. ${esc(r[1])}</option>`).join('')}</optgroup>` : '').join('');
  $('scope').value = S.scope; $('plan').value = S.plan; $('dist').value = S.dist;
  $('scope').onchange = () => { S.scope = $('scope').value; S.all = false; editor(); };
  $('plan').onchange = () => { S.plan = $('plan').value; S.sel = null; results(); };
  $('dist').onchange = () => { S.dist = $('dist').value; S.sel = null; results(); };
  $('exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(SET, null, 1)], {type: 'application/json'})); a.download = 'caste_support.json'; a.click(); };
  $('imp').onclick = () => $('impf').click();
  $('impf').onchange = async () => { const f = $('impf').files[0]; if (!f) return; try { const s = JSON.parse(await f.text()); if (!s.state) throw new Error('not a caste support file'); SET = {state: s.state || {}, dist: s.dist || {}, ac: s.ac || {}}; store(); compute(); editor(); results(); } catch (e) { alert('Could not read that file: ' + e.message); } };
  $('rst').onclick = () => { if (!confirm('Clear every value you have set, for all castes and all places?')) return; SET = {state: {}, dist: {}, ac: {}}; store(); compute(); editor(); results(); };
  compute(); editor(); results();
}
// ---------- editor ----------
function editor() {
  const ix = scopeArea(), tot = new Float64Array(NG); let P = 0;
  ix.forEach((i) => { const o = i * NG; for (let g = 0; g < NG; g++) tot[g] += CP[o + g]; P += VPOP[i]; });
  const list = [...tot].map((x, g) => [g, x]).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]);
  const shown = S.all ? list : list.filter(([, x]) => x / P >= 0.01).slice(0, 25);
  const own = scopeSet();
  $('edw').innerHTML = `<p style="margin:4px 0 8px"><b>${esc(scopeName())}</b> <span class="note">· ${fmt(P)} people</span></p><table><thead><tr><th>Caste</th><th class="n">Share</th><th class="n">People</th><th class="n">YSRCP from %</th><th class="n">YSRCP to %</th><th class="n">Others %</th><th class="n">Alliance %</th><th>Taken from</th><th></th></tr></thead><tbody>${shown.map(([g, x]) => {
    const [v, src] = scopeVal(g), here = !!own[g];
    return `<tr data-g="${g}"><td><b>${esc(M.castes[g])}</b> <span class="note">${M.castecat[g]}</span></td><td class="n">${pct(100 * x / P)}</td><td class="n">${fmt(x)}</td>
    <td class="n"><input type="number" min="0" max="100" step="1" data-f="0" value="${v[0]}" style="width:70px"></td><td class="n"><input type="number" min="0" max="100" step="1" data-f="1" value="${v[1]}" style="width:70px"></td><td class="n"><input type="number" min="0" max="100" step="1" data-f="2" value="${v[2]}" style="width:70px"></td>
    <td class="n">${Math.max(0, 100 - v[1] - v[2])}–${Math.max(0, 100 - v[0] - v[2])}</td><td>${here ? '<b>set here</b>' : `<span class="note">${src === 'default' ? 'starting value' : src}</span>`}</td><td>${here ? '<button class="btn" data-clr="1" style="min-height:28px">Clear</button>' : ''}</td></tr>`; }).join('')}</tbody></table>
  ${list.length > shown.length ? `<p class="note"><button class="btn" id="more" style="min-height:30px">Show all ${list.length} castes</button> Castes under 1% are hidden.</p>` : ''}`;
  if ($('more')) $('more').onclick = () => { S.all = true; editor(); };
  let tmr = null;
  $('edw').oninput = (e) => { const inp = e.target.closest('input[data-f]'); if (!inp) return; const tr = inp.closest('tr'), g = +tr.dataset.g;
    const vals = [...tr.querySelectorAll('input[data-f]')].map((x) => Math.max(0, Math.min(100, +x.value || 0)));
    if (vals[0] > vals[1]) vals[1] = vals[0]; if (vals[1] + vals[2] > 100) vals[2] = 100 - vals[1];
    scopeSet()[g] = vals; store(); clearTimeout(tmr); tmr = setTimeout(() => { compute(); results(); editorCells(tr, vals); }, 250); };
  $('edw').onchange = () => editor();
  $('edw').onclick = (e) => { const b = e.target.closest('button[data-clr]'); if (!b) return; const g = +b.closest('tr').dataset.g; delete scopeSet()[g]; store(); compute(); editor(); results(); };
}
function editorCells(tr, v) { const c = tr.children; c[6].textContent = `${Math.max(0, 100 - v[1] - v[2])}–${Math.max(0, 100 - v[0] - v[2])}`; c[7].innerHTML = '<b>set here</b>'; }
// ---------- results ----------
function results() {
  const idx = S.dist ? dix(S.dist) : ALL();
  const R = {}; M.plans.forEach((p) => R[p.key] = [...seats(p.key, idx).values()]);
  $('cmpw').innerHTML = `<table><thead><tr><th>Plan</th><th class="n">Seats</th><th class="n">Middle<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">YSRCP seats<br><span class="note">low / middle / high</span></th><th class="n">Low end<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">High end<br><span class="note">strong · edge · weak · very weak</span></th></tr></thead><tbody>${M.plans.map((p) => { const L = R[p.key];
    return `<tr class="click ${p.key === S.plan ? 'sel' : ''}" data-p="${p.key}"><td><b>${esc(p.label)}</b></td><td class="n">${L.length}</td>${AP.mCountCell(counts(L))}<td class="n"><b>${wins(L, 'lo')} / ${wins(L, 'lead')} / ${wins(L, 'hi')}</b></td>${AP.mCountCell(counts(L, 'cl'))}${AP.mCountCell(counts(L, 'ch'))}</tr>`; }).join('')}</tbody></table>`;
  $('cmpw').onclick = (e) => { const tr = e.target.closest('tr[data-p]'); if (tr) { S.plan = tr.dataset.p; $('plan').value = S.plan; S.sel = null; results(); } };
  if (!S.dist) {
    $('distw').innerHTML = `<h3 style="margin:14px 0 6px">${esc(M.plans.find((p) => p.key === S.plan).label)}: district by district</h3><div class="tbl" style="max-height:none"><table><thead><tr><th>District</th><th class="n">Seats</th><th class="n">Middle<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">YSRCP seats<br><span class="note">low / middle / high</span></th></tr></thead><tbody>${M.districts.map((d) => { const L = [...seats(S.plan, dix(d.name)).values()];
      return `<tr class="click" data-d="${esc(d.name)}"><td><b>${esc(d.name)}</b></td><td class="n">${L.length}</td>${AP.mCountCell(counts(L))}<td class="n">${wins(L, 'lo')} / ${wins(L, 'lead')} / ${wins(L, 'hi')}</td></tr>`; }).join('')}</tbody></table></div>`;
    $('distw').onclick = (e) => { const tr = e.target.closest('tr[data-d]'); if (tr) { S.dist = tr.dataset.d; $('dist').value = S.dist; S.sel = null; results(); } };
  } else $('distw').innerHTML = '';
  table(idx); drawMap(idx);
}
const acRow = (no) => ACS[S.plan].find((r) => r[0] === no);
const topC = (r, n = 3) => (r && r[11] ? r[11].slice(0, n).map(([g, s]) => `${esc(M.castes[g])} ${(+s).toFixed(0)}%`).join(', ') : '');
let ROWS = [];
function table(idx) {
  const Z = seats(S.plan, idx);
  ROWS = ACS[S.plan].filter((r) => !S.dist || r[3] === S.dist).map((r) => ({r, x: Z.get(r[0]), v: AP.res(r[9])}));
  $('mh').textContent = `3. Seats · ${M.plans.find((p) => p.key === S.plan).label}${S.dist ? ' · ' + S.dist : ' · whole state'}`;
  const act = (v, k) => { const m = AP.marg(v)[k]; return m ? AP.mCell(m) : '<td class="n note">–</td>'; };
  $('tbl').innerHTML = `<thead><tr><th class="n">AC</th><th>Name</th>${S.dist ? '' : '<th>District</th>'}<th class="n">People</th><th>Largest castes</th><th class="n">YSRCP est.</th><th class="n">Alliance est.</th><th class="n">Lead (middle)</th><th>Low · middle · high</th><th class="n">Actual 2019</th><th class="n">Actual 2024</th></tr></thead><tbody>${ROWS.map(({r, x, v}) => x ? `<tr class="click ${r[0] === S.sel ? 'sel' : ''}" data-no="${r[0]}"><td class="n">${r[0]}</td><td><b>${esc(r[1])}</b>${r[2] ? ` <span class="tag res">${r[2]}</span>` : ''}</td>${S.dist ? '' : `<td>${esc(r[3])}</td>`}<td class="n">${fmt(r[4])}</td><td style="min-width:200px">${topC(r)}</td>
    <td class="n">${x.yl.toFixed(1)}–${x.yh.toFixed(1)}%</td><td class="n">${x.ah.toFixed(1)}–${x.al.toFixed(1)}%</td>${AP.mCell({l: x.lead, c: x.c})}<td style="white-space:nowrap">${chip(x.cl, CN[x.cl])} ${chip(x.c, CN[x.c])} ${chip(x.ch, CN[x.ch])}</td>${act(v, 1)}${act(v, 2)}</tr>` : '').join('')}</tbody>`;
  $('tbl').onclick = (e) => { const tr = e.target.closest('tr[data-no]'); if (!tr) return; const r = acRow(+tr.dataset.no); if (!S.dist) S.dist = r[3]; $('dist').value = S.dist; S.sel = r[0]; results(); };
  $('dl').onclick = () => AP.download(`Caste_support_${S.plan}${S.dist ? '_' + S.dist : ''}.csv`, AP.csv([['AC No', 'AC Name', 'Reserved', 'District', 'Population', 'Largest castes', 'YSRCP low %', 'YSRCP high %', 'Alliance low %', 'Alliance high %', 'Lead middle', 'Lead low', 'Lead high', 'Class low', 'Class middle', 'Class high', 'Actual lead 2019', 'Actual lead 2024']]
    .concat(ROWS.filter((o) => o.x).map(({r, x, v}) => { const m = AP.marg(v); return [r[0], r[1], r[2], r[3], r[4], (r[11] || []).slice(0, 3).map(([g, s]) => M.castes[g] + ' ' + (+s).toFixed(0) + '%').join('; '), x.yl.toFixed(1), x.yh.toFixed(1), x.ah.toFixed(1), x.al.toFixed(1), x.lead.toFixed(1), x.lo.toFixed(1), x.hi.toFixed(1), CN[x.cl], CN[x.c], CN[x.ch], m[1] ? m[1].l.toFixed(1) : '', m[2] ? m[2].l.toFixed(1) : '']; }))));
  detail();
}
function detail() {
  const el = $('det'); if (!S.sel) { el.innerHTML = '<p class="note">Click a seat on the map or in the table to see how each caste adds up in it.</p>'; return; }
  const r = acRow(S.sel); if (!r) { el.innerHTML = ''; return; }
  const ix = dix(r[3]).filter((i) => VP[S.plan][i] === S.sel), tot = new Float64Array(NG), y = new Float64Array(NG), a = new Float64Array(NG); let P = 0;
  ix.forEach((i) => { const o = i * NG, d = B.D[B.v[i][1]], ac = B.v[i][4]; for (let g = 0; g < NG; g++) { const x = CP[o + g]; if (!x) continue; const [lo, hi, ot] = eff(g, d, ac); tot[g] += x; y[g] += x * (lo + hi) / 200; a[g] += x * (100 - (lo + hi) / 2 - ot) / 100; } P += VPOP[i]; });
  const list = [...tot].map((x, g) => [g, x]).filter(([, x]) => x / P >= 0.005).sort((p, q) => q[1] - p[1]);
  const x = seats(S.plan, ix).get(S.sel);
  el.innerHTML = `<h2>${r[0]}. ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2><p class="note">${esc(r[3])} · ${fmt(r[4])} people · ${esc(r[8] || '')}</p>
  ${x ? `<p>Estimated YSRCP <b>${x.yl.toFixed(1)}–${x.yh.toFixed(1)}%</b>, Alliance <b>${x.ah.toFixed(1)}–${x.al.toFixed(1)}%</b>, others ${x.o.toFixed(1)}%.<br>YSRCP: ${chip(x.cl, 'low end: ' + CN[x.cl] + ' ' + sgn(x.lo))} ${chip(x.c, 'middle: ' + CN[x.c] + ' ' + sgn(x.lead))} ${chip(x.ch, 'high end: ' + CN[x.ch] + ' ' + sgn(x.hi))}</p>` : ''}
  <div class="tblw"><table><thead><tr><th>Caste</th><th class="n">Share</th><th class="n">People</th><th class="n">To YSRCP</th><th class="n">To Alliance</th></tr></thead><tbody>${list.map(([g, t]) => `<tr><td>${esc(M.castes[g])} <span class="note">${M.castecat[g]}</span></td><td class="n">${pct(100 * t / P)}</td><td class="n">${fmt(t)}</td><td class="n">${fmt(y[g])}</td><td class="n">${fmt(a[g])}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">"To YSRCP / Alliance" = people of that caste in the seat × the middle of its range. Castes under 0.5% are left out.</p>`;
}
async function drawMap(idx) {
  const Z = seats(S.plan, idx), col = (k) => { const x = Z.get(k); return x ? AP.mColor(x.c) : '#e3e6ea'; };
  let topo, obj, ukey; const want = S.dist + S.plan;
  if (S.dist) { const d = M.districts.find((q) => q.name === S.dist);
    try { topo = GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); } catch (e) { delete GEO[d.slug]; $('map').innerHTML = `<text x="10" y="30" style="fill:#b3261e">The district map file geo/d/${esc(d.slug)}.enc could not be opened.</text>`; return; }
    obj = topo.objects.v; ukey = (g) => VP[S.plan][g.properties.i]; }
  else { topo = STATE; obj = STATE.objects['ac_' + S.plan]; ukey = (g) => g.properties['ac_' + S.plan]; }
  if (want !== S.dist + S.plan) return;
  const fs = topojson.feature(topo, obj).features, pr = AP.projFor(fs);
  $('map').setAttribute('viewBox', `-8 -8 ${pr.W + 16} ${pr.H + 16}`);
  const groups = new Map(); obj.geometries.forEach((g) => { const k = ukey(g); if (k == null) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
  let html = '', lab = '';
  groups.forEach((gs, k) => { const g = S.dist ? topojson.merge(topo, gs) : topojson.feature(topo, gs[0]).geometry;
    html += `<path class="f" data-k="${k}" d="${AP.pathOf(g, pr)}" fill="${col(k)}" stroke="${S.sel === k ? '#e63946' : S.dist ? '#111' : '#fff'}" stroke-width="${S.sel === k ? 3 : S.dist ? 1.6 : .4}"/>`;
    if (S.dist) { const c = AP.centroid(g, pr); if (c) lab += `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" text-anchor="middle" style="font-size:${Math.max(10, pr.W / 60)}px;font-weight:800;stroke-width:3px">${k}</text>`; } });
  const outline = S.dist ? '' : `<path d="${AP.linesOf(topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b), pr)}" fill="none" stroke="#222" stroke-width="1"/>`;
  $('map').innerHTML = html + outline + lab;
  $('map').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide(); const k = +p.dataset.k, r = acRow(k), x = Z.get(k); if (!r || !x) return T.hide();
    T.show(e, `<b>${k}. ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${topC(r, 5)}<br>YSRCP ${x.yl.toFixed(1)}–${x.yh.toFixed(1)}% · Alliance ${x.ah.toFixed(1)}–${x.al.toFixed(1)}%<br>Middle: ${CN[x.c]} (${sgn(x.lead)})`); };
  $('map').onmouseleave = () => T.hide();
  $('map').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return; const r = acRow(+p.dataset.k); if (!r) return; if (!S.dist) { S.dist = r[3]; $('dist').value = S.dist; } S.sel = r[0]; results(); };
}
})();
