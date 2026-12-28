(() => {
if (!AP.guard()) return;
AP.nav('plans.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, VC, STATE, S = {plan: 'R1', dist: '', col: 'plan', lvl: 'ac', sel: null, selM: null};
const COLS = [['plan', 'Seats'], ['m14', 'Margin 2014'], ['m19', 'Margin 2019'], ['m24', 'Margin 2024'], ['w14', 'Winner 2014'], ['w19', 'Winner 2019'], ['w24', 'Winner 2024'], ['A', 'Model A'], ['B', 'Model B'], ['C', 'Model C']];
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
  draw();
}
const rowsOf = () => ACS[S.plan].filter((r) => !S.dist || r[3] === S.dist);
const acRow = (no) => ACS[S.plan].find((r) => r[0] === no);
const vVotes = (i) => { const v = B.v[i]; return [v[10], v[11], v[12] - v[10] - v[11], v[13], v[14], v[15] - v[13] - v[14], v[16], v[17], v[18] - v[16] - v[17]]; };
function colourOf(r, no) {
  if (S.col === 'plan') return AP.PAL[no % AP.PAL.length];
  if (!r) return '#e3e6ea';
  if (S.col === 'A') return AP.LC[r.modelA0]; if (S.col === 'B') return AP.LC[r.modelB]; if (S.col === 'C') return r.wins == null ? '#e3e6ea' : AP.WCOL[r.wins];
  if (S.col[0] === 'm') { const m = AP.marg(r)[['14', '19', '24'].indexOf(S.col.slice(1))]; return m ? AP.mColor(m.c) : '#e3e6ea'; }
  const y = r.yrs.find((d) => d.y === '20' + S.col.slice(1)); return y ? AP.LC[y.win] : '#e3e6ea';
}
function legend() {
  if (S.col === 'plan') return '<span class="note">Each colour = one seat. Thick lines = seat borders.</span>';
  if (S.col === 'C') return AP.wLegend();
  if (S.col[0] === 'm') return AP.mLegend() + (S.lvl === 'm' && S.dist ? '<span class="note">Coloured by each mandal\'s own result; dashed lines = mandals.</span>' : '');
  const L = S.col === 'A' || S.col === 'B' ? [['YSRCP', 'Biased to YSRCP'], ['Alliance', 'Biased to Alliance'], ['Neutral', 'Neutral']] : [['YSRCP', 'YSRCP won'], ['Alliance', 'Alliance won'], ['Others', 'Others won']];
  return L.map(([k, t]) => `<span><i style="background:${AP.LC[k]}"></i>${t}</span>`).join('') + (S.lvl === 'm' && S.dist ? '<span class="note">Coloured by each mandal\'s own result; dashed lines = mandals.</span>' : '');
}
function draw() {
  $('plan').value = S.plan; $('dist').value = S.dist;
  [...$('col').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.col));
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  $('lvlw').style.display = S.dist ? '' : 'none';
  const pl = M.plans.find((p) => p.key === S.plan).label;
  $('ttl').textContent = `${pl}${S.dist ? ' · ' + S.dist : ' · whole state'}`;
  history.replaceState(null, '', '#p=' + S.plan + (S.dist ? '&d=' + encodeURIComponent(S.dist) : ''));
  $('leg').innerHTML = legend();
  compare(); table(); mandals(); castes(); (S.dist ? drawDistrict() : drawState()); detail();
}
// ---- plan comparison for the district (or state)
function compare() {
  const base = M.base && (S.dist ? M.base[S.dist] : M.base.__state__);
  if (!base) { $('cmp').innerHTML = '<p class="r">The data files on this site are older than the page code. Upload the data folder from the same update.</p>'; return; }
  const T = {}; M.plans.forEach((p) => T[p.key] = AP.seatTest(ACS[p.key].filter((r) => !S.dist || r[3] === S.dist).map((r) => r[9]), base));
  AP.officialRow(T.P0, base);
  const byPlan = (k) => ACS[k].filter((r) => !S.dist || r[3] === S.dist).map((r) => r[9]), base0 = byPlan('P0');
  const labOf = (p) => p.key === 'P0' ? (S.dist ? 'Existing 2008 seats' : 'Existing 2008 (175 ACs)') : p.label;
  const fbk = new Set(M.fallback.filter((f) => !S.dist || f[1] === S.dist).map((f) => f[0]));
  const y0 = T.R1.yrs;
  $('cmp').innerHTML = `<details open style="margin-bottom:14px"><summary style="cursor:pointer;font-weight:600">Neutral or biased: every plan ${S.dist ? 'in ' + esc(S.dist) : '(whole state)'}</summary>
  <div class="bar" style="border:0;padding:6px 0">${AP.tolSeg()}</div>
  <div class="tbl" style="max-height:none"><table><thead><tr><th>Plan</th><th class="n">Seats</th>${y0.map((d) => `<th class="n">${d.y} YSRCP / Alliance<br><span class="note">fair: ${d.rY[0] === d.rY[1] ? d.rY[0] : d.rY[0] + '–' + d.rY[1]} / ${d.rA[0] === d.rA[1] ? d.rA[0] : d.rA[0] + '–' + d.rA[1]}</span></th>`).join('')}<th>Verdict</th></tr></thead><tbody>${M.plans.map((p) => { const t = T[p.key], ex = p.key === 'P0';
    return `<tr class="click ${p.key === S.plan ? 'sel' : ''}" data-p="${p.key}"><td><b>${esc(ex && S.dist ? 'Existing 2008 seats' : p.label)}</b>${fbk.has(p.key) ? ' <span class="note">(' + (p.key.endsWith('2') ? 'same as map 1' : '= Rank 1') + ' here)</span>' : ''}</td><td class="n">${t.yrs[0].n}</td>${t.yrs.map((d) => `<td class="n">${ex ? d.Y + ' / ' + d.A : AP.seatCell ? '' : ''}${ex ? '' : cellHTML(d)}</td>`).join('')}<td>${ex ? '<span class="note">the benchmark</span>' : AP.verdictTag(t.verdict)}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="note">${AP.TESTNOTE}${S.dist ? '' : ' Whole state: existing = all 175 seats.'} Coloured numbers are outside the fair range. Click a row to open that plan.</p>
  <h3 style="margin:14px 0 6px">Model A, B and C ${S.dist ? 'in ' + esc(S.dist) : '(whole state)'}</h3>
  <div><b>Model A</b><div class="tbl" style="max-height:none">${AP.modelTable(byPlan, M.plans, base0, 'A', labOf)}</div></div><div style="margin-top:10px"><b>Model B</b><div class="tbl" style="max-height:none">${AP.modelTable(byPlan, M.plans, base0, 'B', labOf)}</div></div><div style="margin-top:10px"><b>Model C</b> <span class="note">(seats won 2 or 3 times by each side)</span><div class="tbl" style="max-height:none">${AP.modelTable(byPlan, M.plans, base0, 'C', labOf)}</div></div>
  <p class="note">${AP.MODELNOTE()}</p>
  <h3 style="margin:14px 0 6px">Margins: every plan ${S.dist ? 'in ' + esc(S.dist) : '(whole state)'}</h3>
  <div class="legend">${AP.mLegend()}</div>
  <div class="tbl" style="max-height:none"><table><thead><tr><th>Plan</th><th class="n">Seats</th>${['2014', '2019', '2024'].map((y) => `<th class="n">${y}<br><span class="note">strong · edge · weak · very weak</span></th>`).join('')}<th class="n">YSRCP wins<br><span class="note">14 / 19 / 24</span></th></tr></thead><tbody>${M.plans.map((p) => { const L = byPlan(p.key).map((v) => AP.res(v)), C = AP.mCount(L), w = (k) => C[k].S + C[k].E;
    return `<tr class="click ${p.key === S.plan ? 'sel' : ''}" data-p="${p.key}"><td><b>${esc(labOf(p))}</b></td><td class="n">${L.length}</td>${C.map(AP.mCountCell).join('')}<td class="n"><b>${w(0)} / ${w(1)} / ${w(2)}</b></td></tr>`; }).join('')}</tbody></table></div>
  <h3 style="margin:10px 0 6px">${esc(M.plans.find((p) => p.key === S.plan).label)}: year by year</h3>${S.plan === 'P0' ? '<p class="note">This is the existing map: the benchmark itself.</p>' : AP.testTable(T[S.plan], M.plans.find((p) => p.key === S.plan).label)}</details>`;
  $('cmp').onclick = (e) => { const tr = e.target.closest('tr[data-p]'); if (tr) { S.plan = tr.dataset.p; S.sel = null; draw(); } };
  AP.tolHook(draw);
}
const cellHTML = (d) => { const c = (N, x, p) => x ? `<b style="color:${(x > 0) === (p === 'Y') ? '#1f5fa8' : '#b87800'}">${N}</b>` : N; return `${c(d.Y, d.xY, 'Y')} / ${c(d.A, d.xA, 'A')}`; };
// ---- maps
function svgBase(pr) { $('map').setAttribute('viewBox', `-8 -8 ${pr.W + 16} ${pr.H + 16}`); }
function drawState() {
  const obj = STATE.objects['ac_' + S.plan], fs = topojson.feature(STATE, obj).features, key = 'ac_' + S.plan;
  const pr = AP.projFor(fs); svgBase(pr);
  const dm = topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b);
  const lab = S.plan === 'P0' ? '' : fs.map((f) => { const c = AP.centroid(f.geometry, pr); return c ? `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" text-anchor="middle" style="font-size:6px;stroke-width:1.5px">${f.properties[key]}</text>` : ''; }).join('');
  $('map').innerHTML = fs.map((f) => { const no = f.properties[key], r = acRow(no), x = r && AP.resAC(r);
    return `<path class="f" data-ac="${no}" d="${AP.pathOf(f.geometry, pr)}" fill="${colourOf(x, no)}" stroke="#fff" stroke-width="${S.sel === no ? 2.5 : .4}"/>`; }).join('') +
    `<path d="${AP.linesOf(dm, pr)}" fill="none" stroke="#222" stroke-width="1"/>` + lab;
  hook();
}
const GEO = {};
async function drawDistrict() {
  const d = M.districts.find((x) => x.name === S.dist); const want = S.dist;
  let t; try { t = GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); } catch (e) { delete GEO[d.slug]; AP.cache && delete AP.cache[`geo/d/${d.slug}.json`];
    $('map').setAttribute('viewBox', '0 0 600 120'); $('map').innerHTML = `<text x="300" y="50" text-anchor="middle" style="font-size:15px;fill:#b3261e">The district map file could not be opened: geo/d/${esc(d.slug)}.enc</text><text x="300" y="78" text-anchor="middle" style="font-size:13px;fill:#555">Upload the geo/d folder from the update (28 files).</text>`; return; }
  if (want !== S.dist) return;
  const obj = t.objects.v, fs = topojson.feature(t, obj).features, pr = AP.projFor(fs); svgBase(pr);
  const vp = VP[S.plan], acOf = (f) => vp[f.properties.i];
  const acB = topojson.mesh(t, obj, (a, b) => a === b || acOf(a) !== acOf(b));
  const mB = topojson.mesh(t, obj, (a, b) => a !== b && B.v[a.properties.i][2] !== B.v[b.properties.i][2] && (S.lvl === 'm' || acOf(a) === acOf(b)));
  const resAC = {}; rowsOf().forEach((r) => resAC[r[0]] = AP.resAC(r));
  const MR = mandRes();
  const fill = (i) => { const no = vp[i];
    if (S.lvl === 'm' && S.col !== 'plan') return colourOf(MR.get(B.v[i][2]), no);
    return colourOf(resAC[no] ?? (acRow(no) ? AP.resAC(acRow(no)) : null), no); };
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
    if (p.dataset.ac) { const r = acRow(+p.dataset.ac); const x = r && AP.resAC(r); T.show(e, `<b>${r[0]}. ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${fmt(r[4])} people<br><span style="opacity:.85">${mandLines(r[0])}</span>${x ? `<br>YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Winner 2014 / 2019 / 2024: ${x.yrs.map((d) => d.win).join(' / ')}` : ''}`); return; }
    const i = +p.dataset.i, v = B.v[i], no = VP[S.plan][i], r = acRow(no), x = S.lvl === 'm' ? mandRes().get(v[2]) : AP.resAC(r);
    T.show(e, S.lvl === 'm' ? `<b>${esc(v[2])} mandal</b><br>this spot is in AC ${no} ${esc(r ? r[1] : '')}${x ? `<br>Mandal: YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Winner 2014 / 2019 / 2024: ${x.yrs.map((d) => d.win).join(' / ')}` : ''}`
      : `<b>${no}. ${esc(r ? r[1] : '')}</b>${r && r[2] ? ' (' + r[2] + ')' : ''}<br>${r ? fmt(r[4]) + ' people' : ''}<br><span style="opacity:.85">${mandLines(no)}</span>${x ? `<br>YSRCP ${pct(x.avgY)} · Alliance ${pct(x.avgA)}<br>Winner 2014 / 2019 / 2024: ${x.yrs.map((d) => d.win).join(' / ')}` : ''}`); };
  m.onmouseleave = () => T.hide();
  m.onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return;
    if (p.dataset.ac) { const r = acRow(+p.dataset.ac); S.dist = r[3]; S.sel = r[0]; S.selM = null; draw(); return; }
    S.selM = B.v[+p.dataset.i][2]; S.sel = VP[S.plan][+p.dataset.i]; draw(); };
}
// ---- mandals (whole or part) in each seat of the plan, and the village pop-up
const AMC = {};
function acMandals(no) {
  if (!AMC[S.plan]) { const m = new Map(), mt = AP.mandTotals(B), vp = VP[S.plan];
    B.v.forEach((v, i) => { const k = vp[i] + '|' + v[1] + '|' + v[2]; const o = m.get(k) || {no: vp[i], d: v[1], m: v[2], pop: 0, n: 0}; o.pop += v[5]; o.n++; m.set(k, o); });
    const by = new Map(); m.forEach((o) => { o.whole = o.n === mt.get(o.d + '|' + o.m); if (!by.has(o.no)) by.set(o.no, []); by.get(o.no).push(o); });
    by.forEach((l) => l.sort((a, b) => b.pop - a.pop)); AMC[S.plan] = by; }
  return AMC[S.plan].get(no) || [];
}
const mandChips = (no) => acMandals(no).map((o) => `<button class="mch" data-pm="${no}|${o.d}|${esc(o.m)}">${esc(o.m)}${o.whole ? '' : ' <span class="note">(part)</span>'} <span class="note">${fmt(o.pop)}</span></button>`).join('');
const mandLines = (no) => acMandals(no).map((o) => `${esc(o.m)}${o.whole ? '' : ' (part)'}: ${fmt(o.pop)}`).join('<br>');
function villagePopup(no, d, m) {
  const all = []; B.v.forEach((v, i) => { if (v[1] === d && v[2] === m) all.push(i); });
  let cx = 0, cy = 0, w = 0; all.forEach((i) => { const p = B.v[i][5] + 1; cx += B.v[i][8] * p; cy += B.v[i][9] * p; w += p; }); cx /= w; cy /= w;
  const kx = 111.32 * Math.cos(15.5 * Math.PI / 180), km = (i) => Math.hypot((B.v[i][8] - cx) * kx, (B.v[i][9] - cy) * 110.57);
  const ix = all.filter((i) => VP[S.plan][i] === no).sort((a, b) => km(a) - km(b));
  const r = acRow(no), whole = ix.length === all.length, tot = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let pop = 0, nob = 0;
  const cell = (x, p) => { const a = x.yrs.map((q) => q[p].toFixed(0)).join(' / '); return `${a} <b>· ${x['avg' + p].toFixed(1)}</b>`; };
  const rows = ix.map((i) => { const v = B.v[i], vv = vVotes(i); pop += v[5]; vv.forEach((q, j) => tot[j] += q);
    if (!v[24]) { nob++; return `<tr><td>${esc(v[3])}</td><td class="n">${fmt(v[5])}</td><td class="n">${km(i).toFixed(1)}</td><td colspan="3" class="note">no polling booth of its own (votes at a nearby booth)</td></tr>`; }
    const x = AP.res(vv); return `<tr><td>${esc(v[3])}</td><td class="n">${fmt(v[5])}</td><td class="n">${km(i).toFixed(1)}</td><td class="n">${x ? cell(x, 'Y') : '–'}</td><td class="n">${x ? cell(x, 'A') : '–'}</td><td class="n">${x ? cell(x, 'O') : '–'}</td></tr>`; }).join('');
  const T0 = AP.res(tot);
  const el = document.createElement('div'); el.className = 'modal';
  el.innerHTML = `<div role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button><h2>${esc(m)} mandal${whole ? '' : ' (part)'} in AC ${no}. ${esc(r ? r[1] : '')}</h2>
  <p class="note">${ix.length} villages / towns · ${fmt(pop)} people${whole ? '' : ' of ' + fmt(all.reduce((s, i) => s + B.v[i][5], 0)) + ' in the whole mandal'} · km = distance from the mandal centre · shares are 2014 / 2019 / 2024 · <b>average</b> of the Assembly vote${nob ? ` · ${nob} have no booth of their own` : ''}</p>
  <div class="tbl" style="max-height:70vh"><table><thead><tr><th>Village / town</th><th class="n">People</th><th class="n">km</th><th class="n">YSRCP %</th><th class="n">Alliance %</th><th class="n">Others %</th></tr></thead><tbody>
  <tr style="background:var(--panel2)"><td><b>All of this ${whole ? 'mandal' : 'part'}</b></td><td class="n"><b>${fmt(pop)}</b></td><td></td><td class="n">${T0 ? cell(T0, 'Y') : ''}</td><td class="n">${T0 ? cell(T0, 'A') : ''}</td><td class="n">${T0 ? cell(T0, 'O') : ''}</td></tr>${rows}</tbody></table></div></div>`;
  const close = () => { el.remove(); removeEventListener('keydown', esc_); }; const esc_ = (e) => { if (e.key === 'Escape') close(); };
  el.onclick = (e) => { if (e.target === el || e.target.closest('.x')) close(); }; addEventListener('keydown', esc_);
  document.body.append(el); el.querySelector('.x').focus();
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-pm]'); if (!b) return; e.stopPropagation(); const [no, d, m] = b.dataset.pm.split('|'); villagePopup(+no, +d, m); }, true);
// ---- whole-mandal results in the district
let MRC = {}, MAC = {};
function mandAgg() { const k = S.dist; if (MAC[k]) return MAC[k]; const mp = new Map();
  (DIX[S.dist] || []).forEach((i) => { const v = B.v[i]; const o = mp.get(v[2]) || {pop: 0, v: [0, 0, 0, 0, 0, 0, 0, 0, 0]}; o.pop += v[5]; vVotes(i).forEach((q, j) => o.v[j] += q); mp.set(v[2], o); });
  return MAC[k] = mp; }
function mandRes() { const k = S.dist + AP.bcut(); if (MRC[k]) return MRC[k]; const m = new Map(); mandAgg().forEach((o, n) => m.set(n, AP.res(o.v))); return MRC[k] = m; }
// ---- seat detail
function detail() {
  const el = $('det');
  if (!S.sel) { el.innerHTML = '<p class="note">Click a seat on the map or in the table. Click a mandal name to see its villages.</p>'; return; }
  const r = acRow(S.sel); if (!r) { el.innerHTML = ''; return; }
  const ix = []; VP[S.plan].forEach((no, i) => { if (no === S.sel) ix.push(i); });
  const c = AP.checkSeat(ix, B, {mandTotals: AP.mandTotals(B)}), x = AP.resAC(r);
  const mp = new Map(); ix.forEach((i) => { const k = B.v[i][2]; const o = mp.get(k) || {pop: 0, v: [0, 0, 0, 0, 0, 0, 0, 0, 0], n: 0}; o.pop += B.v[i][5]; o.n++; vVotes(i).forEach((q, j) => o.v[j] += q); mp.set(k, o); });
  const mt = AP.mandTotals(B);
  let vh = '';
  if (S.selM) { const x = mandRes().get(S.selM), o = mandAgg().get(S.selM);
    vh = `<div style="border:2px solid #e63946;border-radius:10px;padding:8px 10px;margin:8px 0"><b>${esc(S.selM)} mandal</b> <span class="note">(whole mandal, ${fmt(o ? o.pop : 0)} people)</span>${AP.yearTable(x)}</div>`; }
  el.innerHTML = `<h2>${r[0]}. ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2>
  <p class="note">${esc(r[3])} district · ${fmt(r[4])} people${r[7] != null ? ` (${sgn(r[7])}% from average)` : ''}</p>${vh}
  <h3 style="margin-top:8px">Rule check</h3><ul class="chk">${AP.checkList(c, B, r[2]).map(([k, i, t]) => `<li><span class="i ${k}">${i}</span><span>${esc(t)}</span></li>`).join('')}</ul>
  <h3 style="margin-top:8px">Results</h3>${AP.yearTable(x)}
  <table style="margin-top:6px"><thead><tr><th>YSRCP margin</th><th class="n">2014</th><th class="n">2019</th><th class="n">2024</th></tr></thead><tbody><tr><td>Lead over the strongest rival (points)</td>${AP.mCells(x)}</tr></tbody></table>
  <ul class="chk" style="margin-top:6px">${AP.modelLines(x)}</ul>
  <h3 style="margin-top:8px">Mandals in this seat <span class="note">(click one for its villages)</span></h3><div class="tblw"><table><thead><tr><th>Mandal</th><th class="n">People</th><th class="n">YSRCP</th><th class="n">Alliance</th><th>Winner 14 / 19 / 24</th></tr></thead><tbody>${[...mp.entries()].sort((a, b) => b[1].pop - a[1].pop).map(([m, o]) => { const q = AP.res(o.v); const whole = o.n === mt.get(B.v[ix.find((i) => B.v[i][2] === m)][1] + '|' + m);
    const dd = B.v[ix.find((i) => B.v[i][2] === m)][1]; return `<tr><td><button class="mch" data-pm="${r[0]}|${dd}|${esc(m)}">${esc(m)}${whole ? '' : ' <span class="note">(part)</span>'}</button></td><td class="n">${fmt(o.pop)}</td><td class="n">${q ? pct(q.avgY) : '–'}</td><td class="n">${q ? pct(q.avgA) : '–'}</td><td>${AP.winTags(q)}</td></tr>`; }).join('')}</tbody></table></div>
  <h3 style="margin-top:10px">Caste make-up</h3>${AP.casteBars(r[11], r[12], M)}`;
}
// ---- seat table
let TR = [];
function table() {
  const rows = rowsOf().map((r) => ({r, x: AP.resAC(r)}));
  const ml = (o, k) => { const m = AP.marg(o.x)[k]; return m ? m.l : -999; };
  TR = rows;
  $('th').textContent = `Seats (${rows.length})`;
  const cols = {no: (o) => o.r[0], name: (o) => o.r[1], dist: (o) => o.r[3], pop: (o) => o.r[4], y: (o) => o.x ? o.x.avgY : -1, a: (o) => o.x ? o.x.avgA : -1, pc: (o) => o.r[10], m14: (o) => ml(o, 0), m19: (o) => ml(o, 1), m24: (o) => ml(o, 2)};
  const render = () => { $('tbl').querySelector('tbody').innerHTML = TR.map(({r, x}) => `<tr class="click ${r[0] === S.sel ? 'sel' : ''}" data-no="${r[0]}"><td class="n">${r[0]}</td><td><b>${esc(r[1])}</b>${r[2] ? ` <span class="tag res">${r[2]}</span>` : ''}</td>${S.dist ? '' : `<td>${esc(r[3])}</td>`}<td class="n">${fmt(r[4])}${r[7] == null ? '' : ` <span class="note">(${sgn(r[7])}%)</span>`}</td><td style="min-width:230px">${mandChips(r[0])}</td>
    <td class="n">${x ? pct(x.avgY) : '–'}</td><td class="n">${x ? pct(x.avgA) : '–'}</td>${AP.mCells(x)}<td>${x ? AP.leanTag(x.modelA0) : ''}</td><td>${x ? AP.leanTag(x.modelB) : ''}</td><td style="white-space:nowrap">${x ? AP.winChip(x.wins) : ''}</td></tr>`).join(''); };
  $('tbl').innerHTML = `<thead><tr><th class="n" data-k="no">AC</th><th data-k="name">Name</th>${S.dist ? '' : '<th data-k="dist">District</th>'}<th class="n" data-k="pop">People</th><th>Mandals <span class="note">(click for villages)</span></th><th class="n" data-k="y">YSRCP (avg)</th><th class="n" data-k="a">Alliance (avg)</th><th class="n" data-k="m14">Margin 2014</th><th class="n" data-k="m19">Margin 2019</th><th class="n" data-k="m24">Margin 2024</th><th>Model A</th><th>Model B</th><th>Model C</th></tr></thead><tbody></tbody>`;
  AP.sortable($('tbl'), TR, cols, render); render();
  $('tbl').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-no]'); if (!tr) return; const r = acRow(+tr.dataset.no); if (!S.dist) S.dist = r[3]; S.sel = r[0]; S.selM = null; draw(); $('det').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
  $('dl').onclick = () => AP.download(`AC_${S.plan}${S.dist ? '_' + S.dist : ''}.csv`, AP.csv([['AC No', 'AC Name', 'Reserved', 'District', 'Population', 'Deviation %', 'Mandals', 'YSRCP 2014 %', 'Alliance 2014 %', 'YSRCP 2019 %', 'Alliance 2019 %', 'YSRCP 2024 %', 'Alliance 2024 %', 'YSRCP avg %', 'Alliance avg %', 'YSRCP lead 2014', 'YSRCP lead 2019', 'YSRCP lead 2024', 'Model A', 'Model B', 'Model C (YSRCP wins of 3)']].concat(TR.map(({r, x}) => [r[0], r[1], r[2], r[3], r[4], r[7], r[8], ...(x ? [0, 1, 2].flatMap((k) => x.yrs[k] ? [x.yrs[k].Y.toFixed(1), x.yrs[k].A.toFixed(1)] : ['', '']) : ['', '', '', '', '', '']), x ? x.avgY.toFixed(1) : '', x ? x.avgA.toFixed(1) : '', ...AP.marg(x).map((m) => m ? m.l.toFixed(1) : ''), x ? x.modelA0 : '', x ? x.modelB : '', x ? x.wins : '']))));
}
function mandals() {
  if (!S.dist) { $('msec').style.display = 'none'; return; } $('msec').style.display = '';
  $('mnote').textContent = 'All villages of each 2011 mandal in this district, whatever seat they fall in.';
  const vp = VP[S.plan], acs = new Map(); DIX[S.dist].forEach((i) => { const k = B.v[i][2]; if (!acs.has(k)) acs.set(k, new Set()); acs.get(k).add(vp[i]); });
  const R = mandRes(), A = mandAgg();
  $('mtbl').innerHTML = `<thead><tr><th>Mandal</th><th class="n">People</th><th class="n">YSRCP (avg)</th><th class="n">Alliance (avg)</th><th class="n">Margin 2014</th><th class="n">Margin 2019</th><th class="n">Margin 2024</th><th>In seats</th></tr></thead><tbody>${[...A.keys()].sort().map((m) => { const x = R.get(m), o = A.get(m);
    return `<tr><td><b>${esc(m)}</b></td><td class="n">${fmt(o.pop)}</td><td class="n">${x ? pct(x.avgY) : '–'}</td><td class="n">${x ? pct(x.avgA) : '–'}</td>${AP.mCells(x)}<td>${[...acs.get(m)].sort((a, b) => a - b).map((a) => a + ' ' + esc((acRow(a) || [])[1] || '')).join(', ')}</td></tr>`; }).join('')}</tbody>`;
}

// ---- caste make-up of every seat and mandal in the district (one table, castes side by side)
function castes() {
  if (!S.dist) { $('csec').style.display = 'none'; return; } $('csec').style.display = '';
  const NG = M.castes.length, vp = VP[S.plan], seat = new Map(), mand = new Map(), tot = new Float64Array(NG); let TP = 0;
  const add = (m, k, i, p, row) => { let o = m.get(k); if (!o) { o = {v: new Float64Array(NG), pop: 0}; m.set(k, o); } for (let g = 0; g < NG; g++) o.v[g] += p * row[g] / 1000; o.pop += p; };
  DIX[S.dist].forEach((i) => { const row = VC.rows[VC.v[i]], p = B.v[i][5]; add(seat, vp[i], i, p, row); add(mand, B.v[i][2], i, p, row); for (let g = 0; g < NG; g++) tot[g] += p * row[g] / 1000; TP += p; });
  const cols = [...tot].map((x, g) => [g, x]).filter(([g]) => !M.castes[g].startsWith('Other')).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g]) => g);
  const mx = Math.max(...cols.map((g) => Math.max(...[...seat.values()].map((o) => 100 * o.v[g] / o.pop))), 1);
  const cellOf = (o, g) => { const x = 100 * o.v[g] / o.pop; return `<td class="n" style="background:${AP.lseq(x, mx)}">${x.toFixed(1)}%<br><span class="note">${fmt(o.v[g])}</span></td>`; };
  const catOf = (o) => ['BC', 'SC', 'ST', 'OC'].map((c) => (100 * [...o.v].reduce((s, x, g) => s + (M.castecat[g] === c ? x : 0), 0) / o.pop).toFixed(0)).join(' / ');
  const head = `<thead><tr><th>__</th><th class="n">People</th>${cols.map((g) => `<th class="n">${esc(M.castes[g])}<br><span class="note">${M.castecat[g]} · district ${(100 * tot[g] / TP).toFixed(1)}%</span></th>`).join('')}<th class="n">BC / SC / ST / OC %</th></tr></thead>`;
  $('cnote').textContent = `The ${cols.length} largest castes of ${S.dist}, in every seat of this plan: share of the seat's people, and the number of people below it. Darker = a bigger share.`;
  $('ctbl').innerHTML = head.replace('__', 'Seat') + `<tbody>${[...seat.keys()].sort((a, b) => a - b).map((no) => { const o = seat.get(no), r = acRow(no);
    return `<tr class="click" data-no="${no}"><td><b>${no}. ${esc(r ? r[1] : '')}</b>${r && r[2] ? ` <span class="tag res">${r[2]}</span>` : ''}<div class="note">${acMandals(no).map((m) => esc(m.m) + (m.whole ? '' : ' (part)')).join(', ')}</div></td><td class="n">${fmt(o.pop)}</td>${cols.map((g) => cellOf(o, g)).join('')}<td class="n">${catOf(o)}</td></tr>`; }).join('')}</tbody>`;
  $('cmtbl').innerHTML = head.replace('__', 'Mandal') + `<tbody>${[...mand.keys()].sort().map((m) => { const o = mand.get(m); return `<tr><td><b>${esc(m)}</b></td><td class="n">${fmt(o.pop)}</td>${cols.map((g) => cellOf(o, g)).join('')}<td class="n">${catOf(o)}</td></tr>`; }).join('')}</tbody>`;
  $('ctbl').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-no]'); if (!tr) return; S.sel = +tr.dataset.no; S.selM = null; draw(); $('det').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
}
})();
