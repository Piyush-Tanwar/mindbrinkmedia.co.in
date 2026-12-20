(() => {
if (!AP.guard()) return;
AP.nav('pcs.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, PCS, STATE, S = {plan: 'R1', col: 'plan', sel: null};
const COLS = [['plan', 'PCs'], ['A', 'Model A'], ['B', 'Model B'], ['w14', 'Winner 2014'], ['w19', 'Winner 2019'], ['w24', 'Winner 2024']];
const hp = new URLSearchParams(location.hash.slice(1)); if (hp.get('p')) S.plan = hp.get('p');
Promise.all([AP.get('data/meta.json'), AP.get('data/acs.json'), AP.get('data/pcs.json'), AP.get('geo/state.json')])
  .then(([m, a, p, st]) => { M = m; ACS = a; PCS = p; STATE = st; init(); })
  .catch((e) => $('det').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);
function init() {
  $('plan').innerHTML = M.plans.map((p) => `<option value="${p.key}">${esc(p.key === 'P0' ? 'Existing 2008 (25 PCs)' : p.label)}</option>`).join('');
  $('col').innerHTML = COLS.map(([k, t]) => `<button data-v="${k}">${t}</button>`).join('');
  $('plan').onchange = () => { S.plan = $('plan').value; S.sel = null; draw(); };
  $('col').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.col = b.dataset.v; draw(); } };
  $('cut').onclick = (e) => { const b = e.target.closest('button'); if (b) { localStorage.setItem('ap-bcut', b.dataset.v); draw(); } };
  draw();
}
const pcRow = (no) => PCS[S.plan].find((r) => r[0] === no);
function colourOf(x, no) {
  if (S.col === 'plan') return AP.PAL[no % AP.PAL.length];
  if (!x) return '#e3e6ea';
  if (S.col === 'A') return AP.LC[x.modelA]; if (S.col === 'B') return AP.LC[x.modelB];
  const y = x.yrs.find((d) => d.y === '20' + S.col.slice(1)); return y ? AP.LC[y.win] : '#e3e6ea';
}
function draw() {
  $('plan').value = S.plan;
  [...$('col').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.col));
  [...$('cut').children].forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === AP.bcut()));
  $('ttl').textContent = 'Parliament (PC) · ' + (S.plan === 'P0' ? 'existing 25 PCs' : M.plans.find((p) => p.key === S.plan).label + ' ACs');
  history.replaceState(null, '', '#p=' + S.plan);
  $('leg').innerHTML = S.col === 'plan' ? '<span class="note">Each colour = one PC; thin lines = AC borders, thick = PC borders.</span>' :
    ((S.col === 'A' || S.col === 'B' ? [[AP.LC.YSRCP, 'Biased to YSRCP'], [AP.LC.Alliance, 'Biased to Alliance'], [AP.LC.Neutral, 'Neutral']] : [[AP.LC.YSRCP, 'YSRCP won'], [AP.LC.Alliance, 'Alliance won'], [AP.LC.Others, 'Others won']])).map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('');
  compare(); map(); table(); detail();
}
function compare() {
  const ranks = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
  const C = {}; M.plans.forEach((p) => { const o = {aY: 0, aA: 0, aN: 0, bY: 0, bA: 0, bN: 0, w: 0, n: 0, x: 0}; PCS[p.key].forEach((r) => { o.n++; if (r[9].length > 1) o.x++; const x = AP.res(r[8]); if (!x) return; o['a' + x.modelA[0]]++; o['b' + x.modelB[0]]++; if (x.avgWin === 'YSRCP') o.w++; }); C[p.key] = o; });
  const wr = ranks.map((p) => C[p].w), v = (p) => p === 'P0' ? '–' : AP.favTag(AP.favours(C[p].w, Math.min(...wr), Math.max(...wr)));
  $('cmp').innerHTML = `<details open style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:600">Neutral or biased: PCs on every AC plan</summary><div class="tbl" style="margin-top:8px;max-height:none"><table><thead><tr><th>AC plan</th><th class="n">PCs</th><th class="n">Model A: YSRCP / Alliance / Neutral</th><th class="n">Model B: YSRCP / Alliance / Neutral</th><th class="n">PCs YSRCP leads (avg)</th><th>Plan favours</th></tr></thead><tbody>${M.plans.map((p) => { const o = C[p.key];
    return `<tr class="click ${p.key === S.plan ? 'sel' : ''}" data-p="${p.key}"><td><b>${esc(p.key === 'P0' ? 'Existing 2008 (25 PCs)' : p.label)}</b></td><td class="n">${o.n}</td><td class="n">${o.aY} / ${o.aA} / ${o.aN}</td><td class="n">${o.bY} / ${o.bA} / ${o.bN}</td><td class="n">${o.w} of ${o.n}</td><td>${v(p.key)}</td></tr>`; }).join('')}</tbody></table></div><p class="note">Plan favours = PCs YSRCP leads on the 3-election average, outside the range of the six ranks (${Math.min(...wr)}–${Math.max(...wr)}).</p></details>`;
  $('cmp').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-p]'); if (tr) { S.plan = tr.dataset.p; S.sel = null; draw(); } };
}
function map() {
  const key = 'ac_' + S.plan, obj = STATE.objects[key], acpc = {}; ACS[S.plan].forEach((r) => acpc[r[0]] = r[10]);
  const fs = topojson.feature(STATE, obj).features, pr = AP.projFor(fs);
  $('map').setAttribute('viewBox', `-8 -8 ${pr.W + 16} ${pr.H + 16}`);
  const groups = {}; obj.geometries.forEach((g) => { const pc = acpc[g.properties[key]]; (groups[pc] = groups[pc] || []).push(g); });
  const pcB = topojson.mesh(STATE, obj, (a, b) => a === b || acpc[a.properties[key]] !== acpc[b.properties[key]]);
  const acB = topojson.mesh(STATE, obj, (a, b) => a !== b && acpc[a.properties[key]] === acpc[b.properties[key]]);
  let html = '', lab = '';
  Object.entries(groups).forEach(([pc, gs]) => { const no = +pc, r = pcRow(no), x = AP.res(r[8]), g = topojson.merge(STATE, gs);
    html += `<path class="f" data-pc="${no}" d="${AP.pathOf(g, pr)}" fill="${colourOf(x, no)}"/>`;
    const c = AP.centroid(g, pr); if (c) lab += `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" text-anchor="middle" style="font-size:11px;font-weight:700;stroke-width:2.5px">${no}</text>`; });
  $('map').innerHTML = html + `<path d="${AP.linesOf(acB, pr)}" fill="none" stroke="#fff" stroke-width=".5" opacity=".8"/><path d="${AP.linesOf(pcB, pr)}" fill="none" stroke="#111" stroke-width="1.4"/>` +
    (S.sel ? `<path d="${AP.linesOf(topojson.mesh(STATE, obj, (a, b) => a === b ? acpc[a.properties[key]] === S.sel : (acpc[a.properties[key]] === S.sel) !== (acpc[b.properties[key]] === S.sel)), pr)}" fill="none" stroke="#e63946" stroke-width="3"/>` : '') + lab;
  const m = $('map');
  m.onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide(); const r = pcRow(+p.dataset.pc), x = AP.res(r[8]);
    T.show(e, `<b>${r[0]}. ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${fmt(r[4])} people (${sgn(r[7])}%)<br>${esc(r[9].join(', '))}${x ? `<br>YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Model A: ${x.modelA} · Model B: ${x.modelB}` : ''}`); };
  m.onmouseleave = () => T.hide();
  m.onclick = (e) => { const p = e.target.closest('path.f'); if (p) { S.sel = +p.dataset.pc; draw(); } };
}
function detail() {
  if (!S.sel) { $('det').innerHTML = '<p class="note">Click a PC on the map or in the table.</p>'; return; }
  const r = pcRow(S.sel), x = AP.res(r[8]), acs = r[3].map((no) => ACS[S.plan].find((a) => a[0] === no));
  const avg = S.plan === 'P0' ? 49569601 / 25 : M.pcavg, ok = Math.abs(r[7]) <= 10;
  $('det').innerHTML = `<h2>${r[0]}. ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2><p class="note">${fmt(r[4])} people · SC ${pct(100 * r[5] / r[4])} · ST ${pct(100 * r[6] / r[4])}</p>
  <h3 style="margin-top:8px">Rule check</h3><ul class="chk">
  <li><span class="i ${ok ? 'g' : 'r'}">${ok ? '✓' : '✗'}</span><span>Population ${fmt(r[4])} (${sgn(r[7])}% from the average ${fmt(avg)})${S.plan === 'P0' ? ' (2008 PCs used the 2001 Census)' : ok ? ' is within ±10%' : ' is outside ±10%'}</span></li>
  <li><span class="i ${acs.length === 7 || S.plan === 'P0' ? 'g' : 'r'}">${acs.length === 7 || S.plan === 'P0' ? '✓' : '✗'}</span><span>${acs.length} ACs, each wholly inside this PC</span></li>
  <li><span class="i g">✓</span><span>One connected piece (built only from neighbouring ACs)</span></li>
  <li><span class="i ${r[9].length > 1 ? 'w' : 'g'}">${r[9].length > 1 ? '!' : '✓'}</span><span>${r[9].length > 1 ? 'Crosses district lines: ' + esc(r[9].join(', ')) : 'Inside one district: ' + esc(r[9][0])}</span></li>
  <li><span class="i">•</span><span>${r[2] ? 'Reserved ' + r[2] + ' (' + (r[2] === 'ST' ? 'one of the ' + M.nst + ' highest ST shares' : 'one of the ' + M.nsc + ' highest SC shares') + ')' : 'General'}</span></li></ul>
  <h3 style="margin-top:8px">Results</h3>${AP.yearTable(x)}<ul class="chk">${AP.modelLines(x)}</ul>
  <h3 style="margin-top:8px">Its ACs</h3><div class="tblw"><table><thead><tr><th>AC</th><th class="n">People</th><th class="n">YSRCP</th><th class="n">Alliance</th><th>Model A</th><th>Model B</th></tr></thead><tbody>${acs.map((a) => { const q = AP.res(a[9]);
    return `<tr><td><a href="plans.html#p=${S.plan}&d=${encodeURIComponent(a[3])}">${a[0]}. ${esc(a[1])}</a>${a[2] ? ' (' + a[2] + ')' : ''}</td><td class="n">${fmt(a[4])}</td><td class="n">${q ? pct(q.avgY) : '–'}</td><td class="n">${q ? pct(q.avgA) : '–'}</td><td>${q ? AP.leanTag(q.modelA) : ''}</td><td>${q ? AP.leanTag(q.modelB) : ''}</td></tr>`; }).join('')}</tbody></table></div>
  <h3 style="margin-top:10px">Caste make-up</h3>${AP.casteBars(r[10], r[11], M)}`;
}
let TR = [];
function table() {
  TR = PCS[S.plan].map((r) => ({r, x: AP.res(r[8])}));
  const name = (no) => (ACS[S.plan].find((a) => a[0] === no) || [])[1];
  $('th').textContent = `PCs (${TR.length})`;
  const cols = {no: (o) => o.r[0], name: (o) => o.r[1], pop: (o) => o.r[4], y: (o) => o.x ? o.x.avgY : -1, a: (o) => o.x ? o.x.avgA : -1, ma: (o) => o.x ? o.x.modelA : '', mb: (o) => o.x ? o.x.modelB : ''};
  const render = () => $('tbl').querySelector('tbody').innerHTML = TR.map(({r, x}) => `<tr class="click ${r[0] === S.sel ? 'sel' : ''}" data-no="${r[0]}"><td class="n">${r[0]}</td><td><b>${esc(r[1])}</b>${r[2] ? ` <span class="tag res">${r[2]}</span>` : ''}</td><td style="min-width:240px">${r[3].map((n) => esc(name(n))).join(', ')}</td><td class="n">${fmt(r[4])} <span class="note">(${sgn(r[7])}%)</span></td><td class="n">${x ? pct(x.avgY) : ''}</td><td class="n">${x ? pct(x.avgA) : ''}</td><td>${x ? AP.leanTag(x.modelA) : ''}</td><td>${x ? AP.leanTag(x.modelB) : ''}</td></tr>`).join('');
  $('tbl').innerHTML = `<thead><tr><th class="n" data-k="no">PC</th><th data-k="name">Name</th><th>Its 7 ACs</th><th class="n" data-k="pop">People</th><th class="n" data-k="y">YSRCP (avg)</th><th class="n" data-k="a">Alliance (avg)</th><th data-k="ma">Model A</th><th data-k="mb">Model B</th></tr></thead><tbody></tbody>`;
  AP.sortable($('tbl'), TR, cols, render); render();
  $('tbl').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-no]'); if (tr) { S.sel = +tr.dataset.no; draw(); $('det').scrollIntoView({behavior: 'smooth', block: 'nearest'}); } };
  $('dl').onclick = () => AP.download(`PC_${S.plan}.csv`, AP.csv([['PC No', 'PC Name', 'Reserved', 'AC Nos', 'AC Names', 'Districts', 'Population', 'Deviation %', 'SC %', 'ST %', 'YSRCP avg %', 'Alliance avg %', 'Model A', 'Model B']].concat(TR.map(({r, x}) => [r[0], r[1], r[2], r[3].join(' '), r[3].map(name).join('; '), r[9].join('; '), r[4], r[7], (100 * r[5] / r[4]).toFixed(1), (100 * r[6] / r[4]).toFixed(1), x ? x.avgY.toFixed(1) : '', x ? x.avgA.toFixed(1) : '', x ? x.modelA : '', x ? x.modelB : '']))));
}
})();
