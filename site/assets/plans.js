(() => {
if (!AP.guard()) return;
AP.nav('plans.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, VC, STATE, S = {plan: 'R1', dist: '', col: 'plan', lvl: 'ac', sel: null, selM: null};
const COLS = [['plan', 'Seats'], ['A', 'Model A'], ['B', 'Model B'], ['w14', 'Winner 2014'], ['w19', 'Winner 2019'], ['w24', 'Winner 2024']];
const hp = new URLSearchParams(location.hash.slice(1));
if (hp.get('d')) S.dist = hp.get('d'); if (hp.get('p')) S.plan = hp.get('p');
Promise.all(['meta', 'acs', 'builder', 'vplans', 'vcaste'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json')]))
  .then(([m, a, b, vp, vc, st]) => { M = m; ACS = a; B = b; VP = vp; VC = vc; STATE = st; init(); })
  .catch((e) => $('det').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

const DIX = {}; // district name -> village indices
function init() {
  B.v.forEach((v, i) => { const d = B.D[v[1]]; (DIX[d] = DIX[d] || []).push(i); });
  $('plan').innerHTML = M.plans.map((p) => `<option value="${p.key}">${esc(p.label)}</option>`).join('');
  $('dist').innerHTML = '<option value="">Whole state</option>' + M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('');
  $('col').innerHTML = COLS.map(([k, t]) => `<button data-v="${k}">${t}</button>`).join('');
  $('plan').value = S.plan; $('dist').value = S.dist;
  $('plan').onchange = () => { S.plan = $('plan').value; S.sel = null; draw(); };
  $('dist').onchange = () => { S.dist = $('dist').value; S.sel = null; draw(); };
  $('col').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.col = b.dataset.v; draw(); };
  $('lvl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.lvl = b.dataset.v; draw(); };
  $('cut').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; localStorage.setItem('ap-bcut', b.dataset.v); draw(); };
  draw();
}
const rowsOf = () => ACS[S.plan].filter((r) => !S.dist || r[3] === S.dist);
const acRow = (no) => ACS[S.plan].find((r) => r[0] === no);
const vVotes = (i) => { const v = B.v[i]; return [v[10], v[11], v[12] - v[10] - v[11], v[13], v[14], v[15] - v[13] - v[14], v[16], v[17], v[18] - v[16] - v[17]]; };
function colourOf(r, no) {
  if (S.col === 'plan') return AP.PAL[no % AP.PAL.length];
  if (!r) return '#e3e6ea';
  if (S.col === 'A') return AP.LC[r.modelA]; if (S.col === 'B') return AP.LC[r.modelB];
  const y = r.yrs.find((d) => d.y === '20' + S.col.slice(1)); return y ? AP.LC[y.win] : '#e3e6ea';
}
function legend() {
  if (S.col === 'plan') return '<span class="note">Each colour = one seat. Thick lines = seat borders.</span>';
  const L = S.col === 'A' || S.col === 'B' ? [['YSRCP', 'Biased to YSRCP'], ['Alliance', 'Biased to Alliance'], ['Neutral', 'Neutral']] : [['YSRCP', 'YSRCP won'], ['Alliance', 'Alliance won'], ['Others', 'Others won']];
  return L.map(([k, t]) => `<span><i style="background:${AP.LC[k]}"></i>${t}</span>`).join('') + (S.lvl === 'm' && S.dist ? '<span class="note">Coloured by each mandal\'s own result; dashed lines = mandals.</span>' : '');
}
function draw() {
  $('plan').value = S.plan; $('dist').value = S.dist;
  [...$('col').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.col));
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  [...$('cut').children].forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === AP.bcut()));
  $('lvlw').style.display = S.dist ? '' : 'none';
  const pl = M.plans.find((p) => p.key === S.plan).label;
  $('ttl').textContent = `${pl}${S.dist ? ' · ' + S.dist : ' · whole state'}`;
  history.replaceState(null, '', '#p=' + S.plan + (S.dist ? '&d=' + encodeURIComponent(S.dist) : ''));
  $('leg').innerHTML = legend();
  compare(); table(); mandals(); (S.dist ? drawDistrict() : drawState()); detail();
}
// ---- plan comparison for the district (or state)
function compare() {
  const ranks = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
  const c = (p) => { const o = {aY: 0, aA: 0, aN: 0, bY: 0, bA: 0, bN: 0, w: 0, n: 0}; ACS[p].filter((r) => !S.dist || r[3] === S.dist).forEach((r) => { const x = AP.res(r[9]); o.n++; if (!x) return; o['a' + x.modelA[0]]++; o['b' + x.modelB[0]]++; if (x.avgWin === 'YSRCP') o.w++; }); return o; };
  const C = {}; M.plans.forEach((p) => C[p.key] = c(p.key));
  const wr = ranks.map((p) => C[p].w), v = (p) => p === 'P0' ? '–' : AP.favTag(AP.favours(C[p].w, Math.min(...wr), Math.max(...wr)));
  const fbk = new Set(M.fallback.filter((f) => !S.dist || f[1] === S.dist).map((f) => f[0]));
  $('cmp').innerHTML = `<details open style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:600">Neutral or biased: every plan ${S.dist ? 'in ' + esc(S.dist) : '(whole state)'}</summary>
  <div class="tbl" style="margin-top:8px;max-height:none"><table><thead><tr><th>Plan</th><th class="n">Seats</th><th class="n">Model A: YSRCP / Alliance / Neutral</th><th class="n">Model B: YSRCP / Alliance / Neutral</th><th class="n">Seats YSRCP leads (avg)</th><th>Plan favours</th></tr></thead><tbody>${M.plans.map((p) => { const o = C[p.key];
    return `<tr class="click ${p.key === S.plan ? 'sel' : ''}" data-p="${p.key}"><td><b>${esc(p.label)}</b>${fbk.has(p.key) ? ' <span class="note">(= Rank 1 in ' + (S.dist ? 'this district' : 'some districts') + ')</span>' : ''}</td><td class="n">${o.n}</td><td class="n">${o.aY} / ${o.aA} / ${o.aN}</td><td class="n">${o.bY} / ${o.bA} / ${o.bN}</td><td class="n">${o.w} of ${o.n}</td><td>${v(p.key)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="note">Plan favours = seats YSRCP leads on the 3-election average, outside the range of Ranks 1–6 (${Math.min(...wr)}–${Math.max(...wr)} here). ${AP.PACK} Click a row to switch plan.</p></details>`;
  $('cmp').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-p]'); if (tr) { S.plan = tr.dataset.p; S.sel = null; draw(); } };
}
// ---- maps
function svgBase(pr) { $('map').setAttribute('viewBox', `-8 -8 ${pr.W + 16} ${pr.H + 16}`); }
function drawState() {
  const obj = STATE.objects['ac_' + S.plan], fs = topojson.feature(STATE, obj).features, key = 'ac_' + S.plan;
  const pr = AP.projFor(fs); svgBase(pr);
  const dm = topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b);
  const lab = S.plan === 'P0' ? '' : fs.map((f) => { const c = AP.centroid(f.geometry, pr); return c ? `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" text-anchor="middle" style="font-size:6px;stroke-width:1.5px">${f.properties[key]}</text>` : ''; }).join('');
  $('map').innerHTML = fs.map((f) => { const no = f.properties[key], r = acRow(no), x = r && AP.res(r[9]);
    return `<path class="f" data-ac="${no}" d="${AP.pathOf(f.geometry, pr)}" fill="${colourOf(x, no)}" stroke="#fff" stroke-width="${S.sel === no ? 2.5 : .4}"/>`; }).join('') +
    `<path d="${AP.linesOf(dm, pr)}" fill="none" stroke="#222" stroke-width="1"/>` + lab;
  hook();
}
const GEO = {};
async function drawDistrict() {
  const d = M.districts.find((x) => x.name === S.dist); const want = S.dist;
  const t = GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); if (want !== S.dist) return;
  const obj = t.objects.v, fs = topojson.feature(t, obj).features, pr = AP.projFor(fs); svgBase(pr);
  const vp = VP[S.plan], acOf = (f) => vp[f.properties.i];
  const acB = topojson.mesh(t, obj, (a, b) => a === b || acOf(a) !== acOf(b));
  const mB = topojson.mesh(t, obj, (a, b) => a !== b && B.v[a.properties.i][2] !== B.v[b.properties.i][2] && (S.lvl === 'm' || acOf(a) === acOf(b)));
  const resAC = {}; rowsOf().forEach((r) => resAC[r[0]] = AP.res(r[9]));
  const MR = mandRes();
  const fill = (i) => { const no = vp[i];
    if (S.lvl === 'm' && S.col !== 'plan') return colourOf(MR.get(B.v[i][2]), no);
    return colourOf(resAC[no] ?? AP.res((acRow(no) || [])[9] || []), no); };
  const AL = new Map(); DIX[S.dist].forEach((i) => { const no = vp[i]; const o = AL.get(no) || {x: 0, y: 0, w: 0}; const w = B.v[i][5] + 1; o.x += B.v[i][8] * w; o.y += B.v[i][9] * w; o.w += w; AL.set(no, o); });
  const fsz = Math.max(10, pr.W / 60);
  $('map').innerHTML = fs.map((f) => `<path class="f" data-i="${f.properties.i}" d="${AP.pathOf(f.geometry, pr)}" fill="${fill(f.properties.i)}"/>`).join('') +
    `<path d="${AP.linesOf(mB, pr)}" fill="none" stroke="${S.lvl === 'm' ? '#333' : '#6b7480'}" stroke-width="${S.lvl === 'm' ? 1 : .6}" stroke-dasharray="3 2"/>` +
    `<path d="${AP.linesOf(acB, pr)}" fill="none" stroke="#111" stroke-width="2"/>` +
    (S.sel ? `<path d="${AP.linesOf(topojson.mesh(t, obj, (a, b) => a === b ? acOf(a) === S.sel : (acOf(a) === S.sel) !== (acOf(b) === S.sel)), pr)}" fill="none" stroke="#e63946" stroke-width="3"/>` : '') +
    [...AL.entries()].map(([no, o]) => { const [x, y] = pr.P([o.x / o.w, o.y / o.w]); return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" style="font-size:${fsz}px;font-weight:800;stroke-width:3px">${no}</text>`; }).join('');
  hook();
}
function hook() {
  const m = $('map');
  m.onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide();
    if (p.dataset.ac) { const r = acRow(+p.dataset.ac); const x = r && AP.res(r[9]); T.show(e, `<b>${r[0]}. ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${fmt(r[4])} people${x ? `<br>YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Model A: ${x.modelA} · Model B: ${x.modelB}` : ''}`); return; }
    const i = +p.dataset.i, v = B.v[i], no = VP[S.plan][i], r = acRow(no), x = S.lvl === 'm' ? mandRes().get(v[2]) : AP.res(r[9]);
    T.show(e, S.lvl === 'm' ? `<b>${esc(v[2])} mandal</b><br>this spot is in AC ${no} ${esc(r ? r[1] : '')}${x ? `<br>Mandal: YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Model A: ${x.modelA} · Model B: ${x.modelB}` : ''}`
      : `<b>${no}. ${esc(r ? r[1] : '')}</b><br>${esc(v[2])} mandal${x ? `<br>YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Model A: ${x.modelA} · Model B: ${x.modelB}` : ''}`); };
  m.onmouseleave = () => T.hide();
  m.onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return;
    if (p.dataset.ac) { const r = acRow(+p.dataset.ac); S.dist = r[3]; S.sel = r[0]; S.selM = null; draw(); return; }
    S.selM = B.v[+p.dataset.i][2]; S.sel = VP[S.plan][+p.dataset.i]; draw(); };
}
// ---- whole-mandal results in the district
let MRC = {}, MAC = {};
function mandAgg() { const k = S.dist; if (MAC[k]) return MAC[k]; const mp = new Map();
  (DIX[S.dist] || []).forEach((i) => { const v = B.v[i]; const o = mp.get(v[2]) || {pop: 0, v: [0, 0, 0, 0, 0, 0, 0, 0, 0]}; o.pop += v[5]; vVotes(i).forEach((q, j) => o.v[j] += q); mp.set(v[2], o); });
  return MAC[k] = mp; }
function mandRes() { const k = S.dist + AP.bcut(); if (MRC[k]) return MRC[k]; const m = new Map(); mandAgg().forEach((o, n) => m.set(n, AP.res(o.v))); return MRC[k] = m; }
// ---- seat detail
function detail() {
  const el = $('det');
  if (!S.sel) { el.innerHTML = '<p class="note">Click a seat on the map or in the table. In a district you can also click a village.</p>'; return; }
  const r = acRow(S.sel); if (!r) { el.innerHTML = ''; return; }
  const ix = []; VP[S.plan].forEach((no, i) => { if (no === S.sel) ix.push(i); });
  const c = AP.checkSeat(ix, B, {mandTotals: AP.mandTotals(B)}), x = AP.res(r[9]);
  const mp = new Map(); ix.forEach((i) => { const k = B.v[i][2]; const o = mp.get(k) || {pop: 0, v: [0, 0, 0, 0, 0, 0, 0, 0, 0], n: 0}; o.pop += B.v[i][5]; o.n++; vVotes(i).forEach((q, j) => o.v[j] += q); mp.set(k, o); });
  const mt = AP.mandTotals(B);
  let vh = '';
  if (S.selM) { const x = mandRes().get(S.selM), o = mandAgg().get(S.selM);
    vh = `<div style="border:2px solid #e63946;border-radius:10px;padding:8px 10px;margin:8px 0"><b>${esc(S.selM)} mandal</b> <span class="note">(whole mandal, ${fmt(o ? o.pop : 0)} people)</span>${AP.yearTable(x)}<ul class="chk">${AP.modelLines(x)}</ul></div>`; }
  el.innerHTML = `<h2>${r[0]}. ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2>
  <p class="note">${esc(r[3])} district · ${fmt(r[4])} people${r[7] != null ? ` (${sgn(r[7])}% from average)` : ''} · PC ${r[10]}</p>${vh}
  <h3 style="margin-top:8px">Rule check</h3><ul class="chk">${AP.checkList(c, B, r[2]).map(([k, i, t]) => `<li><span class="i ${k}">${i}</span><span>${esc(t)}</span></li>`).join('')}</ul>
  <h3 style="margin-top:8px">Results</h3>${AP.yearTable(x)}<ul class="chk">${AP.modelLines(x)}</ul>
  <h3 style="margin-top:8px">Mandals in this seat</h3><div class="tblw"><table><thead><tr><th>Mandal</th><th class="n">People</th><th class="n">YSRCP</th><th class="n">Alliance</th><th>Model A</th><th>Model B</th></tr></thead><tbody>${[...mp.entries()].sort((a, b) => b[1].pop - a[1].pop).map(([m, o]) => { const q = AP.res(o.v); const whole = o.n === mt.get(B.v[ix.find((i) => B.v[i][2] === m)][1] + '|' + m);
    return `<tr><td>${esc(m)}${whole ? '' : ' <span class="note">(part)</span>'}</td><td class="n">${fmt(o.pop)}</td><td class="n">${q ? pct(q.avgY) : '–'}</td><td class="n">${q ? pct(q.avgA) : '–'}</td><td>${q ? AP.leanTag(q.modelA) : ''}</td><td>${q ? AP.leanTag(q.modelB) : ''}</td></tr>`; }).join('')}</tbody></table></div>
  <h3 style="margin-top:10px">Caste make-up</h3>${AP.casteBars(r[11], r[12], M)}`;
}
// ---- seat table
let TR = [];
function table() {
  const rows = rowsOf().map((r) => ({r, x: AP.res(r[9])}));
  TR = rows;
  $('th').textContent = `Seats (${rows.length})`;
  const cols = {no: (o) => o.r[0], name: (o) => o.r[1], dist: (o) => o.r[3], pop: (o) => o.r[4], y: (o) => o.x ? o.x.avgY : -1, a: (o) => o.x ? o.x.avgA : -1, ma: (o) => o.x ? o.x.modelA : '', mb: (o) => o.x ? o.x.modelB : '', pc: (o) => o.r[10]};
  const render = () => { $('tbl').querySelector('tbody').innerHTML = TR.map(({r, x}) => `<tr class="click ${r[0] === S.sel ? 'sel' : ''}" data-no="${r[0]}"><td class="n">${r[0]}</td><td><b>${esc(r[1])}</b>${r[2] ? ` <span class="tag res">${r[2]}</span>` : ''}</td>${S.dist ? '' : `<td>${esc(r[3])}</td>`}<td class="n">${fmt(r[4])}${r[7] == null ? '' : ` <span class="note">(${sgn(r[7])}%)</span>`}</td>
    <td class="n">${x ? pct(x.avgY) : '–'}</td><td class="n">${x ? pct(x.avgA) : '–'}</td><td>${x ? AP.leanTag(x.modelA) : ''}</td><td>${x ? AP.leanTag(x.modelB) : ''}</td><td class="n">${r[10]}</td></tr>`).join(''); };
  $('tbl').innerHTML = `<thead><tr><th class="n" data-k="no">AC</th><th data-k="name">Name</th>${S.dist ? '' : '<th data-k="dist">District</th>'}<th class="n" data-k="pop">People</th><th class="n" data-k="y">YSRCP (avg)</th><th class="n" data-k="a">Alliance (avg)</th><th data-k="ma">Model A</th><th data-k="mb">Model B</th><th class="n" data-k="pc">PC</th></tr></thead><tbody></tbody>`;
  AP.sortable($('tbl'), TR, cols, render); render();
  $('tbl').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-no]'); if (!tr) return; const r = acRow(+tr.dataset.no); if (!S.dist) S.dist = r[3]; S.sel = r[0]; S.selM = null; draw(); $('det').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
  $('dl').onclick = () => AP.download(`AC_${S.plan}${S.dist ? '_' + S.dist : ''}.csv`, AP.csv([['AC No', 'AC Name', 'Reserved', 'District', 'Population', 'Deviation %', 'Mandals', 'YSRCP 2014 %', 'Alliance 2014 %', 'YSRCP 2019 %', 'Alliance 2019 %', 'YSRCP 2024 %', 'Alliance 2024 %', 'YSRCP avg %', 'Alliance avg %', 'Model A', 'Model B YSRCP', 'Model B Alliance', 'Model B', 'PC']].concat(TR.map(({r, x}) => [r[0], r[1], r[2], r[3], r[4], r[7], r[8], ...(x ? [0, 1, 2].flatMap((k) => x.yrs[k] ? [x.yrs[k].Y.toFixed(1), x.yrs[k].A.toFixed(1)] : ['', '']) : ['', '', '', '', '', '']), x ? x.avgY.toFixed(1) : '', x ? x.avgA.toFixed(1) : '', x ? x.modelA : '', x ? x.bY.toFixed(2) : '', x ? x.bA.toFixed(2) : '', x ? x.modelB : '', r[10]]))));
}
function mandals() {
  if (!S.dist) { $('msec').style.display = 'none'; return; } $('msec').style.display = '';
  const vp = VP[S.plan], acs = new Map(); DIX[S.dist].forEach((i) => { const k = B.v[i][2]; if (!acs.has(k)) acs.set(k, new Set()); acs.get(k).add(vp[i]); });
  const R = mandRes(), A = mandAgg();
  $('mtbl').innerHTML = `<thead><tr><th>Mandal</th><th class="n">People</th><th class="n">YSRCP (avg)</th><th class="n">Alliance (avg)</th><th>Model A</th><th>Model B</th><th>In seats</th></tr></thead><tbody>${[...A.keys()].sort().map((m) => { const x = R.get(m), o = A.get(m);
    return `<tr><td><b>${esc(m)}</b></td><td class="n">${fmt(o.pop)}</td><td class="n">${x ? pct(x.avgY) : '–'}</td><td class="n">${x ? pct(x.avgA) : '–'}</td><td>${x ? AP.leanTag(x.modelA) : ''}</td><td>${x ? AP.leanTag(x.modelB) : ''}</td><td>${[...acs.get(m)].sort((a, b) => a - b).map((a) => a + ' ' + esc((acRow(a) || [])[1] || '')).join(', ')}</td></tr>`; }).join('')}</tbody>`;
}
})();
