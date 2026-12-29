/* Heatmaps: how many of 2014, 2019 and 2024 YSRCP won (Model C colours), four plans side by side.
   State or District: coloured by AC or by mandal. Mandal: coloured by village. */
(() => {
if (!AP.guard()) return;
AP.nav('heatmap.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, STATE, MTOPO;
const S = {yr: 'w3', lvl: 'state', unit: 'ac', dist: '', mand: '', sel: null, vsel: null};
let Y9 = null;
const PLANS = [['P0', 'Existing 2008'], ['R1', 'Rank 1'], ['BY', 'YSRCP-biased 1'], ['BA', 'Alliance-biased 1']];
const GEO = {};
Promise.all(['meta', 'acs', 'builder', 'vplans'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json'), AP.get('geo/mandals.json')]))
  .then(async ([m, a, b, vp, st, mt]) => { M = m; ACS = a; B = b; VP = vp; STATE = st; MTOPO = mt; try { Y9 = await AP.get('data/y09.json'); } catch (e) { Y9 = null; } init(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

// wins of 3 (YSRCP vs Alliance) from three years of [Y, A, T]
function winsOf(Y, A, Tt) { let w = 0, n = 0; for (let t = 0; t < 3; t++) if (Tt[t] > 0) { n++; if (Y[t] >= A[t]) w++; } return n ? Math.round(3 * w / n) : null; }
const yearsOf = (Y, A, Tt) => [0, 1, 2].map((t) => Tt[t] > 0 ? {Y: 100 * Y[t] / Tt[t], A: 100 * A[t] / Tt[t], lead: 100 * (Y[t] - A[t]) / Tt[t]} : null);
let VR, MR;
// ---- 2009: Y = INC (taken as YSRCP), A = TDP+BJP alliance, P = PRP (own party)
const PRPCOL = '#c9a7ea';
function r09(x) { if (!x || !(x[3] > 0)) return null; const [Y, A, P, T] = x, y = 100 * Y / T, a = 100 * A / T, p = 100 * P / T;
  const prp = P > Y && P > A, lead = y - Math.max(a, p); return {y, a, p, lead, prp, c: prp ? 'P' : AP.mcat(lead), fill: !!x[4]}; }
const col09 = (r) => !r ? '#e3e6ea' : r.prp ? PRPCOL : AP.MCOL[r.c];
const line09 = (r) => r ? `2009: YSRCP (INC) ${pct(r.y)}, Alliance (TDP+BJP) ${pct(r.a)}, PRP ${pct(r.p)}<br>YSRCP lead over the next party: <b>${sgn(r.lead)}</b>${r.prp ? ' · PRP came first' : ''}${r.fill ? '<br><span class="note">AC average only (Form 20 not read)</span>' : ''}` : '2009: no votes';
const leg09 = () => AP.MCAT.map(([k, t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('') + `<span><i style="background:${PRPCOL}"></i>PRP came first</span><span class="note">2009 lead = YSRCP (INC) share minus the best of Alliance (TDP+BJP) and PRP, in points. Strong: +5 or more · edge: 0 to +5 · weak: 0 to −5 · very weak: below −5.</span>`;
const chips09 = (rs) => { const c = {S: 0, E: 0, W: 0, V: 0, P: 0}; rs.forEach((r) => { if (r) c[r.c]++; }); return `<div class="wt">${['S', 'E', 'W', 'V'].map((k) => `<i style="background:${AP.MCOL[k]}">${c[k]}</i>`).join('')}<i style="background:${PRPCOL}">PRP ${c.P}</i></div>`; };
const is09 = () => S.yr === '09';
const is4 = () => S.yr === 'w4';
// ---- wins of 4 (2009, 2014, 2019, 2024): in 2009 YSRCP (INC) wins only if ahead of both Alliance and PRP
const W4COL = {4: '#7fb3e8', 3: '#8fd18a', 2: '#f7df7c', 1: '#f5b57a', 0: '#f19a90'}, W4NAME = {4: 'safe', 3: 'winnable', 2: 'battleground', 1: 'hard', 0: 'difficult'};
function wins4(yrs, q) { let w = 0, n = 0; (yrs || []).forEach((d) => { if (d) { n++; if (d.Y >= d.A) w++; } }); if (q) { n++; if (q.lead >= 0) w++; } return n ? Math.round(4 * w / n) : null; }
const col4 = (w) => w == null ? '#e3e6ea' : W4COL[w];
const leg4 = () => [4, 3, 2, 1, 0].map((w) => `<span><i style="background:${W4COL[w]}"></i>YSRCP won ${w} of 4 · ${W4NAME[w]}</span>`).join('') + '<span class="note">2009 counts as a YSRCP win when Congress was ahead of both TDP+BJP and PRP.</span>';
const chips4 = (ws) => { const c = {4: 0, 3: 0, 2: 0, 1: 0, 0: 0}; ws.forEach((w) => { if (w != null) c[w]++; }); return `<div class="wt">${[4, 3, 2, 1, 0].map((k) => `<i style="background:${W4COL[k]}">${c[k]}</i>`).join('')}</div>`; };
const seatW4 = (p, r) => { const x = sres(r); return wins4(x ? x.yrs : [], seat09(p, r[0])); };
const mandW4 = (k) => { const r = MR.get(k); return r ? wins4(r.yrs, mand09(k)) : null; };
const chip4 = (w) => w == null ? '<span class="note">–</span>' : `<span class="mchip" style="background:${W4COL[w]}">${w} of 4 · ${W4NAME[w]}</span>`;
const seat09 = (p, k) => Y9 && r09(Y9.ac[p] && Y9.ac[p][k]);
const mand09 = (k) => Y9 && r09(Y9.m[k]);
const mkey = (i) => B.D[B.v[i][1]] + '|' + B.v[i][2];
function init() {
  VR = B.v.map((v) => { const Y = [v[10], v[13], v[16]], A = [v[11], v[14], v[17]], Tt = [v[12], v[15], v[18]]; return {yrs: yearsOf(Y, A, Tt), wins: winsOf(Y, A, Tt)}; });
  const acc = new Map();
  B.v.forEach((v, i) => { const k = mkey(i); let o = acc.get(k); if (!o) { o = {Y: [0, 0, 0], A: [0, 0, 0], T: [0, 0, 0], pop: 0, n: 0}; acc.set(k, o); }
    for (let t = 0; t < 3; t++) { o.Y[t] += v[10 + 3 * t]; o.A[t] += v[11 + 3 * t]; o.T[t] += v[12 + 3 * t]; } o.pop += v[5]; o.n++; });
  MR = new Map(); acc.forEach((o, k) => MR.set(k, {yrs: yearsOf(o.Y, o.A, o.T), wins: winsOf(o.Y, o.A, o.T), pop: o.pop, n: o.n}));
  $('view').innerHTML = `<div class="bar">
   <div class="fld"><span>Election</span><div class="seg" id="yr"><button data-v="w3">Wins of 3 (2014–24)</button><button data-v="w4">Wins of 4 (2009–24)</button><button data-v="09">2009</button></div></div>
   <div class="fld"><span>Show</span><div class="seg" id="lvl"><button data-v="state">State</button><button data-v="dist">District</button><button data-v="mand">Mandal</button></div></div>
   <div class="fld" id="fu"><span>Colour by</span><div class="seg" id="unit"><button data-v="ac">AC level</button><button data-v="m">Mandal level</button></div></div>
   <label class="fld" id="fd"><span>District</span><select id="dist">${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
   <label class="fld" id="fm"><span>Mandal</span><select id="mand"></select></label></div>
  <div class="legend" id="leg"></div>
  <div id="grid"></div>
  <section class="sec" id="dsec"></section>
  <section class="sec" id="csec"></section>`;
  S.dist = M.districts[0].name; $('dist').value = S.dist;
  drawCounts();
  $('yr').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v !== 'w3' && !Y9) { alert('The 2009 data file (data/y09) is missing. Upload it with the other data files.'); return; } S.yr = b.dataset.v; S.vsel = null; if (S.yr !== 'w3' && S.lvl === 'mand') { S.lvl = 'dist'; S.unit = 'm'; } draw(); };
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
  [...$('yr').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.yr));
  $('lvl').querySelector('[data-v=mand]').style.display = S.yr !== 'w3' ? 'none' : '';
  $('leg').innerHTML = is09() ? leg09() : is4() ? leg4() : AP.wLegend();
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  [...$('unit').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.unit));
  $('fu').style.display = S.lvl === 'dist' ? '' : 'none'; $('fd').style.display = S.lvl === 'state' ? 'none' : ''; $('fm').style.display = S.lvl === 'mand' ? '' : 'none';
  if (S.lvl === 'mand') { const ms = mandalsOf(S.dist); if (!ms.includes(S.mand)) S.mand = ms[0]; $('mand').innerHTML = ms.map((m) => `<option>${esc(m)}</option>`).join(''); $('mand').value = S.mand; }
  $('grid').innerHTML = '<p class="loading">Drawing…</p>';
  try {
    if (S.lvl === 'state') drawStateAC();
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
const card = (title, sub, w, svg) => `<div class="hc big"><div class="hh">${title}</div><div class="note" style="text-align:center">${sub}</div>${typeof w === 'string' ? w : chips(w)}${svg}</div>`;
const SUB = (n, what) => is09() ? `${n} ${what} · 2009 lead (YSRCP = INC)` : is4() ? `${n} ${what} · YSRCP won 4 / 3 / 2 / 1 / 0 of 4` : `${n} ${what} · YSRCP won 3 / 2 / 1 / 0 times`;
const svgOf = (pr, inner) => `<svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}">${inner}</svg>`;
// ---- state, by AC
function drawStateAC() {
  const html = PLANS.map(([p, l]) => {
    const obj = STATE.objects['ac_' + p], fs = topojson.feature(STATE, obj).features, pr = AP.projFor(fs, 420);
    const groups = new Map(); obj.geometries.forEach((g) => { const k = g.properties['ac_' + p]; if (k == null) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const byNo = new Map(ACS[p].map((r) => [r[0], r])); let paths = '';
    groups.forEach((gs, k) => { const x = byNo.get(k) && sres(byNo.get(k)), f = is09() ? col09(seat09(p, k)) : is4() ? col4(byNo.get(k) ? seatW4(p, byNo.get(k)) : null) : colW(x ? x.wins : null); paths += `<path class="f" data-p="${p}" data-k="${k}" d="${AP.pathOf(topojson.merge(STATE, gs), pr)}" fill="${f}" stroke="#fff" stroke-width=".4"/>`; });
    const dl = AP.linesOf(topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b), pr);
    return card(l, SUB(ACS[p].length, 'seats'), is09() ? chips09(ACS[p].map((r) => seat09(p, r[0]))) : is4() ? chips4(ACS[p].map((r) => seatW4(p, r))) : seatTally(ACS[p]), svgOf(pr, paths + `<path d="${dl}" fill="none" stroke="#222" stroke-width=".8"/>`)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Click a seat to open its district.</p>`; hook('seat');
}
// ---- district, by AC
async function drawDistAC() {
  const topo = await dtopo(), obj = topo.objects.v, fs = topojson.feature(topo, obj).features, pr = AP.projFor(fs, 420);
  const html = PLANS.map(([p, l]) => {
    const groups = new Map(); obj.geometries.forEach((g) => { const k = VP[p][g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const rows = ACS[p].filter((r) => r[3] === S.dist), byNo = new Map(rows.map((r) => [r[0], r]));
    let paths = '', labs = '';
    groups.forEach((gs, k) => { const g = topojson.merge(topo, gs), r = byNo.get(k), x = r && sres(r), on = S.sel && S.sel.p === p && S.sel.k === k;
      paths += `<path class="f" data-p="${p}" data-k="${k}" d="${AP.pathOf(g, pr)}" fill="${is09() ? col09(seat09(p, k)) : is4() ? col4(r ? seatW4(p, r) : null) : colW(x ? x.wins : null)}" stroke="${on ? '#e63946' : '#111'}" stroke-width="${on ? 3 : 1.2}"/>`;
      const c = AP.centroid(g, pr); if (c && r) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:8.5px;font-weight:700;stroke-width:2.5px">${esc(r[1])}</text>`; });
    return card(l, SUB(rows.length, 'seats'), is09() ? chips09(rows.map((r) => seat09(p, r[0]))) : is4() ? chips4(rows.map((r) => seatW4(p, r))) : seatTally(rows), svgOf(pr, paths + labs)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Click a seat for its results.</p>`; hook('seat');
}
// ---- district, by mandal (each plan's seat borders on top)
async function drawDistMandal() {
  const topo = await dtopo(), obj = topo.objects.v, pr = AP.projFor(topojson.feature(topo, obj).features, 420);
  const pre = S.dist + '|', mf = topojson.feature(MTOPO, {type: 'GeometryCollection', geometries: MTOPO.objects.m.geometries.filter((g) => g.properties.k.startsWith(pre))}).features;
  const fill = mf.map((f) => { const r = MR.get(f.properties.k), c = is09() ? col09(mand09(f.properties.k)) : is4() ? col4(mandW4(f.properties.k)) : colW(r ? r.wins : null); return `<path class="f" data-m="${esc(f.properties.k)}" d="${AP.pathOf(f.geometry, pr)}" fill="${c}" stroke="#fff" stroke-width=".6"/>`; }).join('');
  const mlabs = mf.map((f) => { const c = AP.centroid(f.geometry, pr); return c ? `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:6.5px;font-weight:600;stroke-width:2px">${esc(f.properties.k.split('|')[1])}</text>` : ''; }).join('');
  const w = is09() ? chips09(mf.map((f) => mand09(f.properties.k))) : is4() ? chips4(mf.map((f) => mandW4(f.properties.k))) : mandTally(mf.map((f) => f.properties.k));
  const outer = AP.linesOf(topojson.mesh(topo, obj, (a, b) => a === b), pr);
  const html = PLANS.map(([p, l]) => { const vp = VP[p], sl = AP.linesOf(topojson.mesh(topo, obj, (a, b) => a !== b && vp[a.properties.i] !== vp[b.properties.i]), pr);
    return card(l, SUB(mf.length, 'mandals'), w, svgOf(pr, fill + `<path d="${sl}" fill="none" stroke="#111" stroke-width="1.8"/><path d="${outer}" fill="none" stroke="#111" stroke-width="1.2"/>` + mlabs)); }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Thick lines = seat borders. ${S.yr !== 'w3' ? '2009 is shown down to mandal level only (Form 20 gives booth numbers, not villages).' : 'Click a mandal to see its villages.'}</p>`; hook('mand');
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
    if (kind === 'mand') { const k = p.dataset.m, r = MR.get(k); if (!r) return T.hide(); const [d, m] = k.split('|'); return T.show(e, `<b>${esc(m)} mandal</b> · ${esc(d)}<br>${fmt(r.pop)} people · ${r.n} villages<br>${is09() ? line09(mand09(k)) : is4() ? line09(mand09(k)) + '<br>' + yLines(r.yrs) + '<br>YSRCP won ' + (mandW4(k) == null ? '–' : mandW4(k) + ' of 4') : yLines(r.yrs) + '<br>YSRCP won ' + (r.wins == null ? '–' : r.wins + ' of 3')}`); }
    const r = ACS[p.dataset.p].find((q) => q[0] === +p.dataset.k); if (!r) return T.hide(); const x = sres(r);
    if (is4()) return T.show(e, `<b>${esc(PLANS.find((q) => q[0] === p.dataset.p)[1])} · ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${esc(r[3])}<br>${line09(seat09(p.dataset.p, r[0]))}<br>${x ? x.yrs.map((d) => `${d.y}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.Y - d.A)})`).join('<br>') : ''}<br>YSRCP won ${seatW4(p.dataset.p, r) ?? '–'} of 4`);
    if (is09()) return T.show(e, `<b>${esc(PLANS.find((q) => q[0] === p.dataset.p)[1])} · ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${esc(r[3])}<br>${line09(seat09(p.dataset.p, r[0]))}${p.dataset.p === 'P0' ? '<br><span class="note">Official 2009 result</span>' : ''}`);
    T.show(e, `<b>${esc(PLANS.find((q) => q[0] === p.dataset.p)[1])} · ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${esc(r[3])}<br>${x ? x.yrs.map((d) => `${d.y}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.Y - d.A)})`).join('<br>') + `<br>YSRCP won ${x.wins} of 3` : ''}`); };
  $('grid').onmouseleave = () => T.hide();
  $('grid').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return; T.hide();
    if (kind === 'vil') { S.vsel = +p.dataset.i; draw(); return; }
    if (kind === 'mand') { if (S.yr !== 'w3') return; const [d, m] = p.dataset.m.split('|'); S.lvl = 'mand'; S.dist = d; $('dist').value = d; S.mand = m; S.vsel = null; draw(); window.scrollTo({top: 0, behavior: 'smooth'}); return; }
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
  <tr><td>YSRCP / Alliance</td>${x.yrs.map((d) => `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td>`).join('')}<td rowspan="2">${AP.winChip(x.wins)}<br><span class="note">Model C score ${AP.cFmt(x.cScore)}</span> ${AP.leanTag(x.modelC)}</td></tr>
  <tr><td>Lead (points)</td>${x.yrs.map((d) => `<td class="n">${sgn(d.Y - d.A)}</td>`).join('')}</tr></tbody></table>
  ${(() => { const q = seat09(S.sel.p, r[0]); return q ? `<p style="margin-top:8px"><span class="mchip" style="background:${col09(q)}">2009</span> YSRCP (INC) ${pct(q.y)} · Alliance (TDP+BJP) ${pct(q.a)} · PRP ${pct(q.p)} · lead <b>${sgn(q.lead)}</b>${q.prp ? ' · PRP first' : ''} &nbsp; ${chip4(seatW4(S.sel.p, r))} <span class="note">${S.sel.p === 'P0' ? 'official result' : 'built from mandal totals'}${q.fill ? ' · AC average only' : ''}</span></p>` : ''; })()}</div>`;
}
// ---- mandal win counts table (whole state, by district)
const CSCEN = [
  ['w3', 'Wins of 3 · 2014, 2019, 2024 (Alliance = TDP+JSP+BJP)'],
  ['tb', 'Wins of 4 · 2009 Alliance = TDP+BJP, PRP separate'],
  ['tbp', 'Wins of 4 · 2009 Alliance = TDP+BJP+PRP'],
  ['t', 'Wins of 4 · 2009 TDP alone (party that came first wins)']];
let CS = 'tb';
function cWins(k, sc) {
  const r = MR.get(k); if (!r) return null;
  let y = 0, a = 0, n = 0; r.yrs.forEach((d) => { if (d) { n++; if (d.Y >= d.A) y++; else a++; } });
  if (sc === 'w3') return n ? {y: Math.round(3 * y / n), a: Math.round(3 * a / n), of: 3} : null;
  const q = Y9 && Y9.m[k]; if (!q || !(q[3] > 0)) return null;
  const [I, A, P] = q, Bj = q[5] || 0, Td = A - Bj;
  let wy, wa;
  if (sc === 'tb') { wy = I >= Math.max(A, P); wa = A > Math.max(I, P); }
  else if (sc === 'tbp') { wy = I >= A + P; wa = !wy; }
  else { const top = Math.max(I, Td, P, Bj); wy = I === top; wa = !wy && Td === top; }
  n++; if (wy) y++; if (wa) a++;
  return {y: Math.round(4 * y / n), a: Math.round(4 * a / n), of: 4};
}
function drawCounts() {
  const el = $('csec'); if (!el) return;
  const sc = Y9 ? CS : 'w3', of = sc === 'w3' ? 3 : 4, ks = [...Array(of + 1).keys()].reverse();
  const COL = of === 3 ? AP.WCOL : W4COL, ACOL = (w) => COL[of - w];
  const rows = new Map(), tot = {y: Array(of + 1).fill(0), a: Array(of + 1).fill(0), n: 0}; let skip = 0;
  MR.forEach((r, k) => { const w = cWins(k, sc); if (!w) { skip++; return; } const d = k.split('|')[0];
    let o = rows.get(d); if (!o) { o = {y: Array(of + 1).fill(0), a: Array(of + 1).fill(0), n: 0}; rows.set(d, o); }
    o.y[w.y]++; o.a[w.a]++; o.n++; tot.y[w.y]++; tot.a[w.a]++; tot.n++; });
  const cells = (arr, colf) => ks.map((w) => `<td class="n" style="background:${colf(w)}">${arr[w]}</td>`).join('');
  const line = (name, o, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td>${esc(name)}</td><td class="n">${o.n}</td>${cells(o.y, (w) => COL[w])}${cells(o.a, ACOL)}</tr>`;
  const hd = ks.map((w) => `<th class="n">${w}×</th>`).join('');
  el.innerHTML = `<h2>Mandal win counts</h2>
  <div class="bar"><div class="fld"><span>Count</span><select id="cscen">${CSCEN.map(([v, t]) => `<option value="${v}"${v === sc ? ' selected' : ''}${v !== 'w3' && !Y9 ? ' disabled' : ''}>${t}</option>`).join('')}</select></div></div>
  <p class="note">How many mandals each side won ${of === 4 ? '4, 3, 2, 1 or 0' : '3, 2, 1 or 0'} times. Mandals are the same in every plan. 2014–24: YSRCP vs TDP+JSP+BJP. ${{tb: '2009: Congress = YSRCP; a side wins only if ahead of both others, so mandals where PRP came first count for neither.', tbp: '2009: Congress = YSRCP against TDP+BJP+PRP added together.', t: '2009: Congress = YSRCP, TDP alone; the party that came first wins, so PRP or BJP-first mandals count for neither.', w3: ''}[sc]} ${skip ? skip + ' mandals have no ' + (of === 4 ? '2009 ' : '') + 'figures and are left out.' : ''} 2009 mandal figures are estimates. Colours are from YSRCP’s side: blue = safe for YSRCP, red = safe for the Alliance.</p>
  <div class="tblw"><table><thead><tr><th rowspan="2">District</th><th class="n" rowspan="2">Mandals</th><th colspan="${of + 1}" style="text-align:center">YSRCP won</th><th colspan="${of + 1}" style="text-align:center">Alliance won</th></tr><tr>${hd}${hd}</tr></thead>
  <tbody>${line('Andhra Pradesh (all)', tot, 'tot')}${[...rows.keys()].sort().map((d) => line(d, rows.get(d))).join('')}</tbody></table></div>`;
  $('cscen').onchange = (e) => { CS = e.target.value; drawCounts(); };
}

})();
