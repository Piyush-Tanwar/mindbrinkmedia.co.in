/* Heatmaps: 2014 / 2019 / 2024 side by side, plus how many of the three YSRCP won (Model C colours),
   for the whole state (by seat), a district (by seat or by village) or one mandal (by village). */
(() => {
if (!AP.guard()) return;
AP.nav('heatmap.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP, STATE;
const S = {lvl: 'state', dist: '', mand: '', plan: 'R1', sel: null, vsel: null};
const PLANS = [['P0', 'Existing 2008'], ['R1', 'Rank 1'], ['R2', 'Rank 2'], ['BY', 'YSRCP-biased 1'], ['BA', 'Alliance-biased 1']];
const COLS = [[0, '2014'], [1, '2019'], [2, '2024'], ['w', 'Wins of 3 (Model C)']];
const GEO = {};
Promise.all(['meta', 'acs', 'builder', 'vplans'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json')]))
  .then(([m, a, b, vp, st]) => { M = m; ACS = a; B = b; VP = vp; STATE = st; init(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

// a village's own result: [{Y, A, lead, win}|null] per year, and YSRCP wins of 3
function vres(i) {
  const v = B.v[i], yrs = [0, 1, 2].map((t) => { const Y = v[10 + 3 * t], A = v[11 + 3 * t], Tt = v[12 + 3 * t]; return Tt > 0 ? {Y: 100 * Y / Tt, A: 100 * A / Tt, lead: 100 * (Y - A) / Tt, T: Tt} : null; });
  const h = yrs.filter(Boolean), w = h.filter((d) => d.lead >= 0).length;
  return {yrs, wins: h.length ? Math.round(3 * w / h.length) : null, n: h.length};
}
// year maps use the same order as the wins map: blue = won big, green = won narrowly, yellow = lost narrowly, red = lost big
const YC = {S: AP.WCOL[3], E: AP.WCOL[2], W: AP.WCOL[1], V: AP.WCOL[0]}, YN = {S: 'YSRCP won by 5+ points', E: 'YSRCP won by under 5', W: 'YSRCP lost by under 5', V: 'YSRCP lost by 5+ points'};
const colYear = (lead) => lead == null ? '#e3e6ea' : YC[AP.mcat(lead)];
const colWins = (w) => w == null ? '#e3e6ea' : AP.WCOL[w];
const cellColor = (r, c) => !r ? '#e3e6ea' : c === 'w' ? colWins(r.wins) : (r.yrs[c] ? colYear(r.yrs[c].lead ?? (r.yrs[c].Y - r.yrs[c].A)) : '#e3e6ea');
// seat result from acs rows (already in the chosen counting mode)
function sres(r) { const x = AP.res(r[9]); if (!x) return null; return {yrs: AP.YRS.map((y) => { const d = x.yrs.find((q) => q.y === y); return d ? {Y: d.Y, A: d.A, lead: d.Y - d.A} : null; }), wins: x.wins, x}; }
// share of a seat's people living in villages by YSRCP wins (the score of the spreadsheet idea)
function vscore(ix) { let p = 0, s = 0; const by = {3: 0, 2: 0, 1: 0, 0: 0}; ix.forEach((i) => { const r = VR[i]; if (r.wins == null) return; const q = B.v[i][5]; p += q; s += q * r.wins / 3; by[r.wins] += q; }); return p ? {score: 100 * s / p, by: Object.fromEntries(Object.entries(by).map(([k, q]) => [k, 100 * q / p]))} : null; }
let VR;
function init() {
  VR = B.v.map((_, i) => vres(i));
  $('view').innerHTML = `<div class="bar">
   <div class="fld"><span>Show</span><div class="seg" id="lvl"><button data-v="state">Whole state</button><button data-v="dseat">District · seats</button><button data-v="dvil">District · villages</button><button data-v="mand">Mandal · villages</button></div></div>
   <label class="fld" id="fd"><span>District</span><select id="dist">${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
   <label class="fld" id="fm"><span>Mandal</span><select id="mand"></select></label>
   <label class="fld" id="fp"><span>Seat borders of</span><select id="plan">${PLANS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label></div>
  <div class="legend" id="leg"></div>
  <div id="grid" class="hgrid"></div>
  <section class="sec" id="dsec"></section>`;
  $('dist').value = S.dist = M.districts[0].name; $('plan').value = S.plan;
  $('leg').innerHTML = `<b style="margin-right:6px">2014 / 2019 / 2024:</b>${['S', 'E', 'W', 'V'].map((k) => `<span><i style="background:${YC[k]}"></i>${YN[k]}</span>`).join('')}<br><b style="margin-right:6px">Wins of 3:</b>${AP.wLegend()}<span class="note">grey = no polling booth of its own</span>`;
  $('lvl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.lvl = b.dataset.v; S.sel = S.vsel = null; draw(); };
  $('dist').onchange = () => { S.dist = $('dist').value; S.mand = ''; S.sel = S.vsel = null; draw(); };
  $('mand').onchange = () => { S.mand = $('mand').value; S.vsel = null; draw(); };
  $('plan').onchange = () => { S.plan = $('plan').value; draw(); };
  draw();
}
const dobj = () => M.districts.find((d) => d.name === S.dist);
async function dtopo() { const d = dobj(); try { return GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); } catch (e) { delete GEO[d.slug]; throw new Error(`the district map file geo/d/${d.slug}.enc could not be opened`); } }
function mandalsOf(d) { const s = new Set(); B.v.forEach((v) => { if (B.D[v[1]] === d) s.add(v[2]); }); return [...s].sort(); }
async function draw() {
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  $('fd').style.display = S.lvl === 'state' ? 'none' : ''; $('fm').style.display = S.lvl === 'mand' ? '' : 'none'; $('fp').style.display = S.lvl === 'dvil' || S.lvl === 'mand' ? '' : 'none';
  if (S.lvl === 'mand') { const ms = mandalsOf(S.dist); if (!ms.includes(S.mand)) S.mand = ms[0]; $('mand').innerHTML = ms.map((m) => `<option>${esc(m)}</option>`).join(''); $('mand').value = S.mand; }
  $('grid').innerHTML = '<p class="loading">Drawing…</p>';
  try { if (S.lvl === 'state') drawState(); else if (S.lvl === 'dseat') await drawDSeats(); else await drawVillages(); }
  catch (e) { $('grid').innerHTML = `<p class="r">${esc(e.message)}</p>`; }
  detail();
}
const head = (plans) => `<div></div>${COLS.map(([, t]) => `<div class="hh">${t}</div>`).join('')}`;
const W = 330;
// ---- whole state: every plan's seats
function drawState() {
  let html = head();
  PLANS.forEach(([p, l]) => {
    const obj = STATE.objects['ac_' + p], fs = topojson.feature(STATE, obj).features, pr = AP.projFor(fs, W);
    const groups = new Map(); obj.geometries.forEach((g) => { const k = g.properties['ac_' + p]; if (k == null) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const R = new Map(ACS[p].map((r) => [r[0], sres(r)])), paths = [];
    groups.forEach((gs, k) => paths.push([k, AP.pathOf(topojson.merge(STATE, gs), pr)]));
    const dl = AP.linesOf(topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b), pr);
    html += `<div class="hl"><b>${l}</b><span class="note">${ACS[p].length} seats</span>${tally(R)}</div>` + COLS.map(([c]) => `<div class="hc"><svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}" data-p="${p}">${paths.map(([k, d]) => `<path class="f" data-k="${k}" d="${d}" fill="${cellColor(R.get(k), c)}" stroke="#fff" stroke-width=".4"/>`).join('')}<path d="${dl}" fill="none" stroke="#222" stroke-width=".7"/></svg></div>`).join('');
  });
  $('grid').innerHTML = `<div class="hg">${html}</div>`; hook('seat');
}
// seat counts per column: YSRCP wins in each year, and wins of 3
function tally(R) { const L = [...R.values()].filter(Boolean), y = (t) => L.filter((r) => r.yrs[t] && r.yrs[t].lead >= 0).length, w = {3: 0, 2: 0, 1: 0, 0: 0}; L.forEach((r) => { if (r.wins != null) w[r.wins]++; });
  return `<span class="note">YSRCP won: ${y(0)} · ${y(1)} · ${y(2)}</span><span class="wt">${[3, 2, 1, 0].map((k) => `<i style="background:${AP.WCOL[k]}">${w[k]}</i>`).join('')}</span>`; }
// ---- one district, every plan's seats
async function drawDSeats() {
  const topo = await dtopo(), obj = topo.objects.v, fs = topojson.feature(topo, obj).features, pr = AP.projFor(fs, W);
  let html = head();
  PLANS.forEach(([p, l]) => {
    const groups = new Map(); obj.geometries.forEach((g) => { const k = VP[p][g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const rows = ACS[p].filter((r) => r[3] === S.dist), R = new Map(rows.map((r) => [r[0], sres(r)])), paths = [];
    groups.forEach((gs, k) => { const g = topojson.merge(topo, gs); paths.push([k, AP.pathOf(g, pr), AP.centroid(g, pr)]); });
    html += `<div class="hl"><b>${l}</b><span class="note">${rows.length} seats</span>${tally(R)}</div>` + COLS.map(([c]) => `<div class="hc"><svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}" data-p="${p}">${paths.map(([k, d]) => `<path class="f" data-k="${k}" d="${d}" fill="${cellColor(R.get(k), c)}" stroke="#111" stroke-width="1"/>`).join('')}${paths.map(([k, , ct]) => ct && R.has(k) ? `<text x="${ct[0].toFixed(0)}" y="${ct[1].toFixed(0)}" text-anchor="middle" style="font-size:9px;font-weight:800;stroke-width:2px">${rows.findIndex((r) => r[0] === k) + 1}</text>` : '').join('')}</svg></div>`).join('');
  });
  $('grid').innerHTML = `<div class="hg">${html}</div><p class="note">Numbers = the seat's number inside the district. Click a seat for its results.</p>`; hook('seat');
}
// ---- a district's or a mandal's villages (one row), with one plan's seat borders
async function drawVillages() {
  const topo = await dtopo(), obj = topo.objects.v, geoms = S.lvl === 'mand' ? obj.geometries.filter((g) => B.v[g.properties.i][2] === S.mand) : obj.geometries;
  const sub = {type: 'GeometryCollection', geometries: geoms}, fs = topojson.feature(topo, sub).features, pr = AP.projFor(fs, S.lvl === 'mand' ? 420 : 400);
  const vp = VP[S.plan], paths = fs.map((f) => [f.properties.i, AP.pathOf(f.geometry, pr)]);
  const seat = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a !== b && vp[a.properties.i] !== vp[b.properties.i]), pr);
  const outer = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a === b), pr);
  const mandl = S.lvl === 'dvil' ? AP.linesOf(topojson.mesh(topo, sub, (a, b) => a !== b && B.v[a.properties.i][2] !== B.v[b.properties.i][2]), pr) : '';
  const cnt = (c) => { const w = {3: 0, 2: 0, 1: 0, 0: 0}, y = {S: 0, E: 0, W: 0, V: 0}; geoms.forEach((g) => { const r = VR[g.properties.i]; if (c === 'w') { if (r.wins != null) w[r.wins] += B.v[g.properties.i][5]; } else if (r.yrs[c]) y[AP.mcat(r.yrs[c].lead)] += B.v[g.properties.i][5]; });
    const tot = Object.values(c === 'w' ? w : y).reduce((s, x) => s + x, 0) || 1, o = c === 'w' ? w : y, keys = c === 'w' ? [3, 2, 1, 0] : ['S', 'E', 'W', 'V'];
    return `<div class="wt">${keys.map((k) => `<i style="background:${c === 'w' ? AP.WCOL[k] : YC[k]}" title="share of people">${(100 * o[k] / tot).toFixed(0)}%</i>`).join('')}</div>`; };
  const html = COLS.map(([c, t]) => `<div class="hc big"><div class="hh">${t}</div><svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}">${paths.map(([i, d]) => `<path class="f v" data-i="${i}" d="${d}" fill="${cellColor(VR[i], c)}" stroke="${S.vsel === i ? '#e63946' : '#fff'}" stroke-width="${S.vsel === i ? 2.5 : .3}"/>`).join('')}<path d="${mandl}" fill="none" stroke="#555" stroke-width=".7" stroke-dasharray="3 2"/><path d="${seat}" fill="none" stroke="#111" stroke-width="1.6"/><path d="${outer}" fill="none" stroke="#111" stroke-width="1.2"/></svg>${cnt(c)}</div>`).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">${S.lvl === 'mand' ? `${esc(S.mand)} mandal: ${geoms.length} villages.` : `${esc(S.dist)}: ${geoms.length} villages; dashed lines = mandals.`} Thick lines = seat borders of ${esc(PLANS.find((p) => p[0] === S.plan)[1])}. Percentages under each map = share of people. ${S.lvl === 'dvil' ? 'Click a village to open its mandal.' : 'Click a village for its results.'}</p>`;
  hook('vil');
}
function hook(kind) {
  $('grid').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide();
    if (kind === 'vil') { const i = +p.dataset.i, v = B.v[i], r = VR[i]; T.show(e, `<b>${esc(v[3])}</b> · ${esc(v[2])}<br>${fmt(v[5])} people<br>${r.yrs.map((d, t) => d ? `${AP.YRS[t]}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.lead)})` : `${AP.YRS[t]}: no booth of its own`).join('<br>')}<br>YSRCP won ${r.wins == null ? '–' : r.wins + ' of 3'}`); return; }
    const pl = p.closest('svg').dataset.p, k = +p.dataset.k, r = ACS[pl].find((q) => q[0] === k); if (!r) return T.hide(); const x = sres(r);
    T.show(e, `<b>${esc(PLANS.find((q) => q[0] === pl)[1])} · ${k}. ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${esc(r[3])}<br>${x ? x.yrs.map((d, t) => d ? `${AP.YRS[t]}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.lead)})` : '').join('<br>') + `<br>YSRCP won ${x.wins} of 3` : ''}`); };
  $('grid').onmouseleave = () => T.hide();
  $('grid').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return;
    if (kind === 'vil') { const i = +p.dataset.i; if (S.lvl === 'dvil') { S.lvl = 'mand'; S.mand = B.v[i][2]; S.vsel = i; draw(); } else { S.vsel = i; draw(); } return; }
    const pl = p.closest('svg').dataset.p, k = +p.dataset.k, r = ACS[pl].find((q) => q[0] === k); if (!r) return; S.sel = {p: pl, k}; if (S.lvl === 'state') { S.dist = r[3]; $('dist').value = S.dist; } detail(); $('dsec').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
}
function detail() {
  const el = $('dsec');
  if (S.lvl === 'mand') { // village table for the mandal
    const ix = B.v.map((v, i) => B.D[v[1]] === S.dist && v[2] === S.mand ? i : -1).filter((i) => i >= 0).sort((a, b) => B.v[b][5] - B.v[a][5]);
    const vp = VP[S.plan], nm = (k) => { const r = ACS[S.plan].find((q) => q[0] === k); return r ? `${r[0]}. ${esc(r[1])}` : k; };
    el.innerHTML = `<h2>${esc(S.mand)} mandal: village by village</h2><p class="note">Lead = YSRCP share minus the Alliance's, in points. Seat = the seat of ${esc(PLANS.find((p) => p[0] === S.plan)[1])} the village is in.</p>
    <div class="tbl"><table><thead><tr><th>Village</th><th class="n">People</th><th>Seat</th>${AP.YRS.map((y) => `<th class="n">${y}<br><span class="note">YSRCP / Alliance</span></th><th class="n">Lead</th>`).join('')}<th>Wins of 3</th></tr></thead><tbody>${ix.map((i) => { const v = B.v[i], r = VR[i];
      return `<tr class="${i === S.vsel ? 'sel' : ''}" data-i="${i}"><td><b>${esc(v[3])}</b></td><td class="n">${fmt(v[5])}</td><td>${nm(vp[i])}</td>${r.yrs.map((d) => d ? `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td><td class="n mc" style="background:${colYear(d.lead)}">${sgn(d.lead)}</td>` : '<td class="n note" colspan="2">no booth of its own</td>').join('')}<td>${AP.winChip(r.wins)}</td></tr>`; }).join('')}</tbody></table></div>`;
    el.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { S.vsel = +tr.dataset.i; draw(); } };
    if (S.vsel != null) { const tr = el.querySelector(`tr[data-i="${S.vsel}"]`); if (tr) tr.scrollIntoView({block: 'nearest'}); }
    return; }
  if (!S.sel) { el.innerHTML = ''; return; }
  const r = ACS[S.sel.p].find((q) => q[0] === S.sel.k), x = sres(r), ix = B.v.map((v, i) => VP[S.sel.p][i] === r[0] ? i : -1).filter((i) => i >= 0), vs = vscore(ix);
  el.innerHTML = `<div class="card"><h2>${esc(PLANS.find((q) => q[0] === S.sel.p)[1])} · ${r[0]}. ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2><p class="note">${esc(r[3])} · ${fmt(r[4])} people · ${esc((r[8] || '').toString())}</p>
  <table><thead><tr><th></th>${AP.YRS.map((y) => `<th class="n">${y}</th>`).join('')}<th>Wins of 3</th></tr></thead><tbody>
  <tr><td>YSRCP / Alliance</td>${x.yrs.map((d) => d ? `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td>` : '<td class="n">–</td>').join('')}<td rowspan="2">${AP.winChip(x.wins)} ${AP.leanTag(x.x.modelC)}</td></tr>
  <tr><td>Lead (points)</td>${x.yrs.map((d) => d ? `<td class="n mc" style="background:${colYear(d.lead)}">${sgn(d.lead)}</td>` : '<td></td>').join('')}</tr></tbody></table>
  ${vs ? `<p style="margin-top:10px">People of this seat living in villages YSRCP won 3 / 2 / 1 / 0 times: ${[3, 2, 1, 0].map((k) => `<span class="mchip" style="background:${AP.WCOL[k]}">${k} of 3: ${vs.by[k].toFixed(0)}%</span>`).join(' ')}<br><span class="note">Village score (population × wins ÷ 3): <b>${vs.score.toFixed(0)}%</b> for YSRCP, ${(100 - vs.score).toFixed(0)}% for the Alliance.</span></p>` : ''}</div>`;
}
})();
