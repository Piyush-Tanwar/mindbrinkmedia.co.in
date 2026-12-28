/* Heatmaps: how many of 2014, 2019 and 2024 YSRCP won (Model C colours), four plans side by side.
   State or District: coloured by AC or by mandal. Mandal: coloured by village. */
(() => {
if (!AP.guard()) return;
AP.nav('heatmap.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, STATE, MTOPO;
const S = {lvl: 'state', unit: 'ac', dist: '', mand: '', sel: null, vsel: null};
const PLANS = [['P0', 'Existing 2008'], ['R1', 'Rank 1'], ['BY', 'YSRCP-biased 1'], ['BA', 'Alliance-biased 1']];
const GEO = {};
Promise.all(['meta', 'acs', 'builder', 'vplans'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json'), AP.get('geo/mandals.json')]))
  .then(([m, a, b, vp, st, mt]) => { M = m; ACS = a; B = b; VP = vp; STATE = st; MTOPO = mt; init(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

// wins of 3 (YSRCP vs Alliance) from three years of [Y, A, T]
function winsOf(Y, A, Tt) { let w = 0, n = 0; for (let t = 0; t < 3; t++) if (Tt[t] > 0) { n++; if (Y[t] >= A[t]) w++; } return n ? Math.round(3 * w / n) : null; }
const yearsOf = (Y, A, Tt) => [0, 1, 2].map((t) => Tt[t] > 0 ? {Y: 100 * Y[t] / Tt[t], A: 100 * A[t] / Tt[t], lead: 100 * (Y[t] - A[t]) / Tt[t]} : null);
let VR, MR;
const mkey = (i) => B.D[B.v[i][1]] + '|' + B.v[i][2];
function init() {
  VR = B.v.map((v) => { const Y = [v[10], v[13], v[16]], A = [v[11], v[14], v[17]], Tt = [v[12], v[15], v[18]]; return {yrs: yearsOf(Y, A, Tt), wins: winsOf(Y, A, Tt)}; });
  const acc = new Map();
  B.v.forEach((v, i) => { const k = mkey(i); let o = acc.get(k); if (!o) { o = {Y: [0, 0, 0], A: [0, 0, 0], T: [0, 0, 0], pop: 0, n: 0}; acc.set(k, o); }
    for (let t = 0; t < 3; t++) { o.Y[t] += v[10 + 3 * t]; o.A[t] += v[11 + 3 * t]; o.T[t] += v[12 + 3 * t]; } o.pop += v[5]; o.n++; });
  MR = new Map(); acc.forEach((o, k) => MR.set(k, {yrs: yearsOf(o.Y, o.A, o.T), wins: winsOf(o.Y, o.A, o.T), pop: o.pop, n: o.n}));
  $('view').innerHTML = `<div class="bar">
   <div class="fld"><span>Show</span><div class="seg" id="lvl"><button data-v="state">State</button><button data-v="dist">District</button><button data-v="mand">Mandal</button></div></div>
   <div class="fld" id="fu"><span>Colour by</span><div class="seg" id="unit"><button data-v="ac">AC level</button><button data-v="m">Mandal level</button></div></div>
   <label class="fld" id="fd"><span>District</span><select id="dist">${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
   <label class="fld" id="fm"><span>Mandal</span><select id="mand"></select></label></div>
  <div class="legend">${AP.wLegend()}</div>
  <div id="grid"></div>
  <section class="sec" id="dsec"></section>`;
  S.dist = M.districts[0].name; $('dist').value = S.dist;
  $('lvl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.lvl = b.dataset.v; S.sel = S.vsel = null; draw(); };
  $('unit').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.unit = b.dataset.v; S.sel = null; draw(); };
  $('dist').onchange = () => { S.dist = $('dist').value; S.mand = ''; S.sel = S.vsel = null; draw(); };
  $('mand').onchange = () => { S.mand = $('mand').value; S.vsel = null; draw(); };
  draw();
}
const dobj = () => M.districts.find((d) => d.name === S.dist);
async function dtopo() { const d = dobj(); try { return GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); } catch (e) { delete GEO[d.slug]; throw new Error(`The district map file geo/d/${d.slug}.enc could not be opened.`); } }
function mandalsOf(d) { const s = new Set(); B.v.forEach((v) => { if (B.D[v[1]] === d) s.add(v[2]); }); return [...s].sort(); }
async function draw() {
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  [...$('unit').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.unit));
  $('fu').style.display = S.lvl === 'mand' ? 'none' : ''; $('fd').style.display = S.lvl === 'state' ? 'none' : ''; $('fm').style.display = S.lvl === 'mand' ? '' : 'none';
  if (S.lvl === 'mand') { const ms = mandalsOf(S.dist); if (!ms.includes(S.mand)) S.mand = ms[0]; $('mand').innerHTML = ms.map((m) => `<option>${esc(m)}</option>`).join(''); $('mand').value = S.mand; }
  $('grid').innerHTML = '<p class="loading">Drawing…</p>';
  try {
    if (S.lvl === 'state') S.unit === 'ac' ? drawStateAC() : drawStateMandal();
    else if (S.lvl === 'dist') S.unit === 'ac' ? await drawDistAC() : await drawDistMandal();
    else await drawVillages();
  } catch (e) { $('grid').innerHTML = `<p class="r">${esc(e.message)}</p>`; }
  detail();
}
const colW = (w) => w == null ? '#e3e6ea' : AP.WCOL[w];
const sres = (r) => AP.res(r[9]);
const chips = (w) => `<div class="wt">${[3, 2, 1, 0].map((k) => `<i style="background:${AP.WCOL[k]}">${w[k]}</i>`).join('')}</div>`;
function seatTally(rows) { const w = {3: 0, 2: 0, 1: 0, 0: 0}; rows.forEach((r) => { const x = sres(r); if (x && x.wins != null) w[x.wins]++; }); return w; }
function mandTally(keys) { const w = {3: 0, 2: 0, 1: 0, 0: 0}; keys.forEach((k) => { const r = MR.get(k); if (r && r.wins != null) w[r.wins]++; }); return w; }
const card = (title, sub, w, svg) => `<div class="hc big"><div class="hh">${title}</div><div class="note" style="text-align:center">${sub}</div>${chips(w)}${svg}</div>`;
const svgOf = (pr, inner) => `<svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}">${inner}</svg>`;
// ---- state, by AC
function drawStateAC() {
  const html = PLANS.map(([p, l]) => {
    const obj = STATE.objects['ac_' + p], fs = topojson.feature(STATE, obj).features, pr = AP.projFor(fs, 420);
    const groups = new Map(); obj.geometries.forEach((g) => { const k = g.properties['ac_' + p]; if (k == null) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const byNo = new Map(ACS[p].map((r) => [r[0], r])); let paths = '';
    groups.forEach((gs, k) => { const x = byNo.get(k) && sres(byNo.get(k)); paths += `<path class="f" data-p="${p}" data-k="${k}" d="${AP.pathOf(topojson.merge(STATE, gs), pr)}" fill="${colW(x ? x.wins : null)}" stroke="#fff" stroke-width=".4"/>`; });
    const dl = AP.linesOf(topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b), pr);
    return card(l, `${ACS[p].length} seats · YSRCP won 3 / 2 / 1 / 0 times`, seatTally(ACS[p]), svgOf(pr, paths + `<path d="${dl}" fill="none" stroke="#222" stroke-width=".8"/>`)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Click a seat to open its district.</p>`; hook('seat');
}
// ---- state, by mandal (the same mandal colours under every plan; each plan's seat borders on top)
function drawStateMandal() {
  const fs = topojson.feature(MTOPO, MTOPO.objects.m).features, pr = AP.projFor(fs, 420);
  const fill = fs.map((f) => { const r = MR.get(f.properties.k); return `<path class="f" data-m="${esc(f.properties.k)}" d="${AP.pathOf(f.geometry, pr)}" fill="${colW(r ? r.wins : null)}" stroke="#fff" stroke-width=".2"/>`; }).join('');
  const w = mandTally(fs.map((f) => f.properties.k));
  const html = PLANS.map(([p, l]) => { const sl = AP.linesOf(topojson.mesh(STATE, STATE.objects['ac_' + p], (a, b) => a !== b), pr);
    return card(l, `${fs.length} mandals · YSRCP won 3 / 2 / 1 / 0 times · ${ACS[p].length} seat borders`, w, svgOf(pr, fill + `<path d="${sl}" fill="none" stroke="#111" stroke-width=".5"/>`)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Click a mandal to see its villages.</p>`; hook('mand');
}
// ---- district, by AC
async function drawDistAC() {
  const topo = await dtopo(), obj = topo.objects.v, fs = topojson.feature(topo, obj).features, pr = AP.projFor(fs, 420);
  const html = PLANS.map(([p, l]) => {
    const groups = new Map(); obj.geometries.forEach((g) => { const k = VP[p][g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const rows = ACS[p].filter((r) => r[3] === S.dist), byNo = new Map(rows.map((r) => [r[0], r]));
    let paths = '', labs = '';
    groups.forEach((gs, k) => { const g = topojson.merge(topo, gs), r = byNo.get(k), x = r && sres(r), on = S.sel && S.sel.p === p && S.sel.k === k;
      paths += `<path class="f" data-p="${p}" data-k="${k}" d="${AP.pathOf(g, pr)}" fill="${colW(x ? x.wins : null)}" stroke="${on ? '#e63946' : '#111'}" stroke-width="${on ? 3 : 1.2}"/>`;
      const c = AP.centroid(g, pr); if (c && r) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:10px;font-weight:800;stroke-width:2.5px">${rows.indexOf(r) + 1}</text>`; });
    return card(l, `${rows.length} seats · YSRCP won 3 / 2 / 1 / 0 times`, seatTally(rows), svgOf(pr, paths + labs)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Numbers = the seat's number inside the district. Click a seat for its results.</p>`; hook('seat');
}
// ---- district, by mandal (each plan's seat borders on top)
async function drawDistMandal() {
  const topo = await dtopo(), obj = topo.objects.v, pr = AP.projFor(topojson.feature(topo, obj).features, 420);
  const pre = S.dist + '|', mf = topojson.feature(MTOPO, {type: 'GeometryCollection', geometries: MTOPO.objects.m.geometries.filter((g) => g.properties.k.startsWith(pre))}).features;
  const fill = mf.map((f) => { const r = MR.get(f.properties.k); return `<path class="f" data-m="${esc(f.properties.k)}" d="${AP.pathOf(f.geometry, pr)}" fill="${colW(r ? r.wins : null)}" stroke="#fff" stroke-width=".6"/>`; }).join('');
  const w = mandTally(mf.map((f) => f.properties.k));
  const outer = AP.linesOf(topojson.mesh(topo, obj, (a, b) => a === b), pr);
  const html = PLANS.map(([p, l]) => { const vp = VP[p], sl = AP.linesOf(topojson.mesh(topo, obj, (a, b) => a !== b && vp[a.properties.i] !== vp[b.properties.i]), pr);
    const rows = ACS[p].filter((r) => r[3] === S.dist), idx = new Map(rows.map((r, j) => [r[0], j + 1])), groups = new Map();
    obj.geometries.forEach((g) => { const k = vp[g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    let labs = ''; groups.forEach((gs, k) => { const c = AP.centroid(topojson.merge(topo, gs), pr); if (c && idx.has(k)) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:11px;font-weight:800;stroke-width:3px">${idx.get(k)}</text>`; });
    return card(l, `${mf.length} mandals · YSRCP won 3 / 2 / 1 / 0 times`, w, svgOf(pr, fill + `<path d="${sl}" fill="none" stroke="#111" stroke-width="1.8"/><path d="${outer}" fill="none" stroke="#111" stroke-width="1.2"/>` + labs)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Thick lines = seat borders; numbers = the seat's number inside the district. Click a mandal to see its villages.</p>`; hook('mand');
}
// ---- one mandal, by village
async function drawVillages() {
  const topo = await dtopo(), obj = topo.objects.v, geoms = obj.geometries.filter((g) => B.v[g.properties.i][2] === S.mand);
  const sub = {type: 'GeometryCollection', geometries: geoms}, fs = topojson.feature(topo, sub).features, pr = AP.projFor(fs, 420);
  const fill = fs.map((f) => `<path class="f v" data-i="${f.properties.i}" d="${AP.pathOf(f.geometry, pr)}" fill="${colW(VR[f.properties.i].wins)}" stroke="${S.vsel === f.properties.i ? '#e63946' : '#fff'}" stroke-width="${S.vsel === f.properties.i ? 2.5 : .3}"/>`).join('');
  const outer = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a === b), pr);
  const w = {3: 0, 2: 0, 1: 0, 0: 0}; geoms.forEach((g) => { const r = VR[g.properties.i]; if (r.wins != null) w[r.wins]++; });
  const html = PLANS.map(([p, l]) => {
    const vp = VP[p], seat = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a !== b && vp[a.properties.i] !== vp[b.properties.i]), pr);
    const rows = ACS[p].filter((r) => r[3] === S.dist), idx = new Map(rows.map((r, j) => [r[0], j + 1])), groups = new Map();
    geoms.forEach((g) => { const k = vp[g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    let labs = ''; groups.forEach((gs, k) => { const c = AP.centroid(topojson.merge(topo, gs), pr); if (c && idx.has(k)) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:11px;font-weight:800;stroke-width:3px">${idx.get(k)}</text>`; });
    return card(l, `${geoms.length} villages · YSRCP won 3 / 2 / 1 / 0 times`, w, svgOf(pr, fill + `<path d="${seat}" fill="none" stroke="#111" stroke-width="1.8"/><path d="${outer}" fill="none" stroke="#111" stroke-width="1.2"/>` + labs)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">${esc(S.mand)} mandal. Thick lines = seat borders; numbers = the seat's number inside the district.</p>`; hook('vil');
}
const yLines = (yrs) => yrs.map((d, t) => d ? `${AP.YRS[t]}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.lead)})` : `${AP.YRS[t]}: no votes`).join('<br>');
function hook(kind) {
  $('grid').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide();
    if (kind === 'vil') { const i = +p.dataset.i, v = B.v[i], r = VR[i]; return T.show(e, `<b>${esc(v[3])}</b> · ${esc(v[2])}<br>${fmt(v[5])} people<br>${yLines(r.yrs)}<br>YSRCP won ${r.wins == null ? '–' : r.wins + ' of 3'}`); }
    if (kind === 'mand') { const k = p.dataset.m, r = MR.get(k); if (!r) return T.hide(); const [d, m] = k.split('|'); return T.show(e, `<b>${esc(m)} mandal</b> · ${esc(d)}<br>${fmt(r.pop)} people · ${r.n} villages<br>${yLines(r.yrs)}<br>YSRCP won ${r.wins == null ? '–' : r.wins + ' of 3'}`); }
    const r = ACS[p.dataset.p].find((q) => q[0] === +p.dataset.k); if (!r) return T.hide(); const x = sres(r);
    T.show(e, `<b>${esc(PLANS.find((q) => q[0] === p.dataset.p)[1])} · ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${esc(r[3])}<br>${x ? x.yrs.map((d) => `${d.y}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.Y - d.A)})`).join('<br>') + `<br>YSRCP won ${x.wins} of 3` : ''}`); };
  $('grid').onmouseleave = () => T.hide();
  $('grid').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return; T.hide();
    if (kind === 'vil') { S.vsel = +p.dataset.i; draw(); return; }
    if (kind === 'mand') { const [d, m] = p.dataset.m.split('|'); S.lvl = 'mand'; S.dist = d; $('dist').value = d; S.mand = m; S.vsel = null; draw(); window.scrollTo({top: 0, behavior: 'smooth'}); return; }
    const r = ACS[p.dataset.p].find((q) => q[0] === +p.dataset.k); if (!r) return;
    if (S.lvl === 'state') { S.lvl = 'dist'; S.dist = r[3]; $('dist').value = r[3]; }
    S.sel = {p: p.dataset.p, k: r[0]}; draw().then(() => $('dsec').scrollIntoView({behavior: 'smooth', block: 'nearest'})); };
}
function detail() {
  const el = $('dsec');
  if (S.lvl === 'mand') {
    const ix = B.v.map((v, i) => B.D[v[1]] === S.dist && v[2] === S.mand ? i : -1).filter((i) => i >= 0).sort((a, b) => B.v[b][5] - B.v[a][5]);
    const nm = (p, k) => { const rows = ACS[p].filter((r) => r[3] === S.dist), j = rows.findIndex((r) => r[0] === k); return j < 0 ? '' : `${j + 1}. ${esc(rows[j][1])}`; };
    const lc = (l) => colW(l >= 0 ? (l >= 5 ? 3 : 2) : (l > -5 ? 1 : 0));
    el.innerHTML = `<h2>${esc(S.mand)} mandal: village by village</h2><p class="note">Lead = YSRCP share minus the Alliance's, in points (blue = won by 5+, green = won by under 5, yellow = lost by under 5, red = lost by 5+). The last four columns show the seat the village is in under each plan.</p>
    <div class="tbl"><table><thead><tr><th>Village</th><th class="n">People</th>${AP.YRS.map((y) => `<th class="n">${y}<br><span class="note">YSRCP / Alliance</span></th><th class="n">Lead</th>`).join('')}<th>Wins of 3</th>${PLANS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${ix.map((i) => { const v = B.v[i], r = VR[i];
      return `<tr class="${i === S.vsel ? 'sel' : ''}" data-i="${i}"><td><b>${esc(v[3])}</b></td><td class="n">${fmt(v[5])}</td>${r.yrs.map((d) => d ? `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td><td class="n mc" style="background:${lc(d.lead)}">${sgn(d.lead)}</td>` : '<td class="n note" colspan="2">no booth of its own</td>').join('')}<td>${AP.winChip(r.wins)}</td>${PLANS.map(([p]) => `<td>${nm(p, VP[p][i])}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
    el.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { S.vsel = +tr.dataset.i; draw(); } };
    if (S.vsel != null) { const tr = el.querySelector(`tr[data-i="${S.vsel}"]`); if (tr) tr.scrollIntoView({block: 'nearest'}); }
    return; }
  if (S.lvl !== 'dist' || S.unit !== 'ac' || !S.sel) { el.innerHTML = ''; return; }
  const r = ACS[S.sel.p].find((q) => q[0] === S.sel.k); if (!r) { el.innerHTML = ''; return; }
  const x = sres(r);
  el.innerHTML = `<div class="card"><h2>${esc(PLANS.find((q) => q[0] === S.sel.p)[1])} · ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2><p class="note">${esc(r[3])} · ${fmt(r[4])} people · ${esc(String(r[8] || ''))}</p>
  <table><thead><tr><th></th>${x.yrs.map((d) => `<th class="n">${d.y}</th>`).join('')}<th>Wins of 3</th></tr></thead><tbody>
  <tr><td>YSRCP / Alliance</td>${x.yrs.map((d) => `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td>`).join('')}<td rowspan="2">${AP.winChip(x.wins)}</td></tr>
  <tr><td>Lead (points)</td>${x.yrs.map((d) => `<td class="n">${sgn(d.Y - d.A)}</td>`).join('')}</tr></tbody></table></div>`;
}
})();
