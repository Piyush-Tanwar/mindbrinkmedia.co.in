/* Heatmaps: how many of 2014, 2019 and 2024 YSRCP won (Model C colours), four plans side by side.
   District = each plan's seats; AC = the district's villages under each plan's seat borders; Mandal = one mandal's villages. */
(() => {
if (!AP.guard()) return;
AP.nav('heatmap.html');
const {$, esc, fmt, pct, sgn} = AP;
const T = AP.tip();
let M, ACS, B, VP;
const S = {lvl: 'dist', dist: '', mand: '', sel: null, vsel: null};
const PLANS = [['P0', 'Existing 2008'], ['R1', 'Rank 1'], ['BY', 'YSRCP-biased 1'], ['BA', 'Alliance-biased 1']];
const GEO = {};
Promise.all(['meta', 'acs', 'builder', 'vplans'].map((n) => AP.get(`data/${n}.json`)))
  .then(([m, a, b, vp]) => { M = m; ACS = a; B = b; VP = vp; init(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

// a village's own result per year, and how many of the three YSRCP won (YSRCP vs Alliance)
function vres(i) {
  const v = B.v[i], yrs = [0, 1, 2].map((t) => { const Y = v[10 + 3 * t], A = v[11 + 3 * t], Tt = v[12 + 3 * t]; return Tt > 0 ? {Y: 100 * Y / Tt, A: 100 * A / Tt, lead: 100 * (Y - A) / Tt} : null; });
  const h = yrs.filter(Boolean), w = h.filter((d) => d.lead >= 0).length;
  return {yrs, wins: h.length ? Math.round(3 * w / h.length) : null};
}
const colW = (w) => w == null ? '#e3e6ea' : AP.WCOL[w];
const sres = (r) => AP.res(r[9]);
let VR;
function init() {
  VR = B.v.map((_, i) => vres(i));
  $('view').innerHTML = `<div class="bar">
   <div class="fld"><span>Show</span><div class="seg" id="lvl"><button data-v="dist">District</button><button data-v="ac">AC</button><button data-v="mand">Mandal</button></div></div>
   <label class="fld"><span>District</span><select id="dist">${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
   <label class="fld" id="fm"><span>Mandal</span><select id="mand"></select></label></div>
  <div class="legend">${AP.wLegend()}<span class="note">grey = no polling booth of its own</span></div>
  <p class="note" id="lvlnote"></p>
  <div id="grid"></div>
  <section class="sec" id="dsec"></section>`;
  S.dist = M.districts[0].name; $('dist').value = S.dist;
  $('lvl').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.lvl = b.dataset.v; S.sel = S.vsel = null; draw(); };
  $('dist').onchange = () => { S.dist = $('dist').value; S.mand = ''; S.sel = S.vsel = null; draw(); };
  $('mand').onchange = () => { S.mand = $('mand').value; S.vsel = null; draw(); };
  draw();
}
const dobj = () => M.districts.find((d) => d.name === S.dist);
async function dtopo() { const d = dobj(); try { return GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); } catch (e) { delete GEO[d.slug]; throw new Error(`The district map file geo/d/${d.slug}.enc could not be opened.`); } }
function mandalsOf(d) { const s = new Set(); B.v.forEach((v) => { if (B.D[v[1]] === d) s.add(v[2]); }); return [...s].sort(); }
const NOTE = {dist: 'Each seat coloured by how many of 2014, 2019 and 2024 YSRCP won it. Click a seat for its results.',
  ac: 'Every village coloured by how many of the three YSRCP won there, with each plan\'s seat borders on top: you can see which strong and weak villages each seat takes in. Click a village to open its mandal.',
  mand: 'The mandal\'s villages coloured by how many of the three YSRCP won there, with each plan\'s seat borders. The table below has every village, year by year.'};
async function draw() {
  [...$('lvl').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === S.lvl));
  $('fm').style.display = S.lvl === 'mand' ? '' : 'none'; $('lvlnote').textContent = NOTE[S.lvl];
  if (S.lvl === 'mand') { const ms = mandalsOf(S.dist); if (!ms.includes(S.mand)) S.mand = ms[0]; $('mand').innerHTML = ms.map((m) => `<option>${esc(m)}</option>`).join(''); $('mand').value = S.mand; }
  $('grid').innerHTML = '<p class="loading">Drawing…</p>';
  try { if (S.lvl === 'dist') await drawSeats(); else await drawVillages(); } catch (e) { $('grid').innerHTML = `<p class="r">${esc(e.message)}</p>`; }
  detail();
}
// seats of one plan, by YSRCP wins of 3 (counts of seats)
function seatTally(rows) { const w = {3: 0, 2: 0, 1: 0, 0: 0}; rows.forEach((r) => { const x = sres(r); if (x && x.wins != null) w[x.wins]++; }); return w; }
const chips = (w, pctOf) => `<div class="wt">${[3, 2, 1, 0].map((k) => `<i style="background:${AP.WCOL[k]}">${pctOf ? (100 * w[k] / (pctOf || 1)).toFixed(0) + '%' : w[k]}</i>`).join('')}</div>`;
async function drawSeats() {
  const topo = await dtopo(), obj = topo.objects.v, fs = topojson.feature(topo, obj).features, pr = AP.projFor(fs, 420);
  const html = PLANS.map(([p, l]) => {
    const groups = new Map(); obj.geometries.forEach((g) => { const k = VP[p][g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const rows = ACS[p].filter((r) => r[3] === S.dist), byNo = new Map(rows.map((r) => [r[0], r])), w = seatTally(rows);
    let paths = '', labs = '';
    groups.forEach((gs, k) => { const g = topojson.merge(topo, gs), r = byNo.get(k), x = r && sres(r);
      paths += `<path class="f" data-p="${p}" data-k="${k}" d="${AP.pathOf(g, pr)}" fill="${colW(x ? x.wins : null)}" stroke="${S.sel && S.sel.p === p && S.sel.k === k ? '#e63946' : '#111'}" stroke-width="${S.sel && S.sel.p === p && S.sel.k === k ? 3 : 1.2}"/>`;
      const c = AP.centroid(g, pr); if (c && r) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:10px;font-weight:800;stroke-width:2.5px">${rows.indexOf(r) + 1}</text>`; });
    return `<div class="hc big"><div class="hh">${l}</div><div class="note" style="text-align:center">${rows.length} seats · seats YSRCP won 3 / 2 / 1 / 0 times</div>${chips(w)}<svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}">${paths}${labs}</svg></div>`; }).join('');
  $('grid').innerHTML = `<div class="hv">${html}</div><p class="note">Numbers = the seat's number inside the district.</p>`;
  hookSeats();
}
async function drawVillages() {
  const topo = await dtopo(), obj = topo.objects.v, geoms = S.lvl === 'mand' ? obj.geometries.filter((g) => B.v[g.properties.i][2] === S.mand) : obj.geometries;
  const sub = {type: 'GeometryCollection', geometries: geoms}, fs = topojson.feature(topo, sub).features, pr = AP.projFor(fs, 420);
  const fill = fs.map((f) => `<path class="f v" data-i="${f.properties.i}" d="${AP.pathOf(f.geometry, pr)}" fill="${colW(VR[f.properties.i].wins)}" stroke="${S.vsel === f.properties.i ? '#e63946' : '#fff'}" stroke-width="${S.vsel === f.properties.i ? 2.5 : .3}"/>`).join('');
  const outer = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a === b), pr);
  const mandl = S.lvl === 'ac' ? AP.linesOf(topojson.mesh(topo, sub, (a, b) => a !== b && B.v[a.properties.i][2] !== B.v[b.properties.i][2]), pr) : '';
  // share of people by village wins (the same for every plan, since the villages are the same)
  const w = {3: 0, 2: 0, 1: 0, 0: 0}; let tp = 0; geoms.forEach((g) => { const r = VR[g.properties.i]; if (r.wins != null) { w[r.wins] += B.v[g.properties.i][5]; tp += B.v[g.properties.i][5]; } });
  const html = PLANS.map(([p, l]) => {
    const vp = VP[p], seat = AP.linesOf(topojson.mesh(topo, sub, (a, b) => a !== b && vp[a.properties.i] !== vp[b.properties.i]), pr);
    // seat numbers inside the district, placed at the biggest piece of each seat inside this view
    const rows = ACS[p].filter((r) => r[3] === S.dist), idx = new Map(rows.map((r, j) => [r[0], j + 1])), groups = new Map();
    geoms.forEach((g) => { const k = vp[g.properties.i]; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    let labs = ''; groups.forEach((gs, k) => { const c = AP.centroid(topojson.merge(topo, gs), pr); if (c && idx.has(k)) labs += `<text x="${c[0].toFixed(0)}" y="${c[1].toFixed(0)}" text-anchor="middle" style="font-size:11px;font-weight:800;stroke-width:3px">${idx.get(k)}</text>`; });
    return `<div class="hc big"><div class="hh">${l}</div><svg viewBox="-4 -4 ${pr.W + 8} ${pr.H + 8}">${fill}<path d="${mandl}" fill="none" stroke="#555" stroke-width=".7" stroke-dasharray="3 2"/><path d="${seat}" fill="none" stroke="#111" stroke-width="1.8"/><path d="${outer}" fill="none" stroke="#111" stroke-width="1.2"/>${labs}</svg></div>`; }).join('');
  $('grid').innerHTML = `<p style="margin:8px 0 0">People living in villages YSRCP won 3 / 2 / 1 / 0 times: ${[3, 2, 1, 0].map((k) => `<span class="mchip" style="background:${AP.WCOL[k]}">${k} of 3: ${(100 * w[k] / (tp || 1)).toFixed(0)}%</span>`).join(' ')}</p>
  <div class="hv">${html}</div><p class="note">${S.lvl === 'mand' ? `${esc(S.mand)} mandal: ${geoms.length} villages.` : `${esc(S.dist)}: ${geoms.length} villages; dashed lines = mandals.`} Thick lines = seat borders; numbers = the seat's number inside the district.</p>`;
  hookVillages();
}
function vtip(i) { const v = B.v[i], r = VR[i]; return `<b>${esc(v[3])}</b> · ${esc(v[2])}<br>${fmt(v[5])} people<br>${r.yrs.map((d, t) => d ? `${AP.YRS[t]}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.lead)})` : `${AP.YRS[t]}: no booth of its own`).join('<br>')}<br>YSRCP won ${r.wins == null ? '–' : r.wins + ' of 3'}`; }
function hookVillages() {
  $('grid').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide(); T.show(e, vtip(+p.dataset.i)); };
  $('grid').onmouseleave = () => T.hide();
  $('grid').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return; const i = +p.dataset.i; if (S.lvl === 'ac') S.lvl = 'mand'; S.mand = B.v[i][2]; S.vsel = i; draw(); };
}
function hookSeats() {
  $('grid').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide(); const r = ACS[p.dataset.p].find((q) => q[0] === +p.dataset.k); if (!r) return T.hide(); const x = sres(r);
    T.show(e, `<b>${esc(PLANS.find((q) => q[0] === p.dataset.p)[1])} · ${esc(r[1])}</b>${r[2] ? ' (' + r[2] + ')' : ''}<br>${x ? x.yrs.map((d) => `${d.y}: YSRCP ${pct(d.Y)}, Alliance ${pct(d.A)} (${sgn(d.Y - d.A)})`).join('<br>') + `<br>YSRCP won ${x.wins} of 3` : ''}`); };
  $('grid').onmouseleave = () => T.hide();
  $('grid').onclick = (e) => { const p = e.target.closest('path.f'); if (!p) return; S.sel = {p: p.dataset.p, k: +p.dataset.k}; drawSeats().then(detail); $('dsec').scrollIntoView({behavior: 'smooth', block: 'nearest'}); };
}
function detail() {
  const el = $('dsec');
  if (S.lvl === 'mand') {
    const ix = B.v.map((v, i) => B.D[v[1]] === S.dist && v[2] === S.mand ? i : -1).filter((i) => i >= 0).sort((a, b) => B.v[b][5] - B.v[a][5]);
    const nm = (p, k) => { const rows = ACS[p].filter((r) => r[3] === S.dist), j = rows.findIndex((r) => r[0] === k); return j < 0 ? '' : `${j + 1}. ${esc(rows[j][1])}`; };
    el.innerHTML = `<h2>${esc(S.mand)} mandal: village by village</h2><p class="note">Lead = YSRCP share minus the Alliance's, in points. The last four columns show the seat the village is in under each plan.</p>
    <div class="tbl"><table><thead><tr><th>Village</th><th class="n">People</th>${AP.YRS.map((y) => `<th class="n">${y}<br><span class="note">YSRCP / Alliance</span></th><th class="n">Lead</th>`).join('')}<th>Wins of 3</th>${PLANS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${ix.map((i) => { const v = B.v[i], r = VR[i];
      return `<tr class="${i === S.vsel ? 'sel' : ''}" data-i="${i}"><td><b>${esc(v[3])}</b></td><td class="n">${fmt(v[5])}</td>${r.yrs.map((d) => d ? `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td><td class="n mc" style="background:${colW(d.lead >= 0 ? (d.lead >= 5 ? 3 : 2) : (d.lead > -5 ? 1 : 0))}">${sgn(d.lead)}</td>` : '<td class="n note" colspan="2">no booth of its own</td>').join('')}<td>${AP.winChip(r.wins)}</td>${PLANS.map(([p]) => `<td>${nm(p, VP[p][i])}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>
    <p class="note">Lead colours: blue = YSRCP won by 5+ points, green = won by under 5, yellow = lost by under 5, red = lost by 5+.</p>`;
    el.querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) { S.vsel = +tr.dataset.i; draw(); } };
    if (S.vsel != null) { const tr = el.querySelector(`tr[data-i="${S.vsel}"]`); if (tr) tr.scrollIntoView({block: 'nearest'}); }
    return; }
  if (S.lvl !== 'dist' || !S.sel) { el.innerHTML = ''; return; }
  const r = ACS[S.sel.p].find((q) => q[0] === S.sel.k); if (!r) { el.innerHTML = ''; return; }
  const x = sres(r), ix = B.v.map((v, i) => VP[S.sel.p][i] === r[0] ? i : -1).filter((i) => i >= 0);
  let p = 0; const by = {3: 0, 2: 0, 1: 0, 0: 0}; ix.forEach((i) => { const q = VR[i]; if (q.wins == null) return; by[q.wins] += B.v[i][5]; p += B.v[i][5]; });
  el.innerHTML = `<div class="card"><h2>${esc(PLANS.find((q) => q[0] === S.sel.p)[1])} · ${esc(r[1])} ${r[2] ? `<span class="tag res">${r[2]}</span>` : ''}</h2><p class="note">${esc(r[3])} · ${fmt(r[4])} people · ${esc(String(r[8] || ''))}</p>
  <table><thead><tr><th></th>${x.yrs.map((d) => `<th class="n">${d.y}</th>`).join('')}<th>Wins of 3</th></tr></thead><tbody>
  <tr><td>YSRCP / Alliance</td>${x.yrs.map((d) => `<td class="n">${pct(d.Y)} / ${pct(d.A)}</td>`).join('')}<td rowspan="2">${AP.winChip(x.wins)}</td></tr>
  <tr><td>Lead (points)</td>${x.yrs.map((d) => `<td class="n">${sgn(d.Y - d.A)}</td>`).join('')}</tr></tbody></table>
  ${p ? `<p style="margin-top:10px">People of this seat living in villages YSRCP won 3 / 2 / 1 / 0 times: ${[3, 2, 1, 0].map((k) => `<span class="mchip" style="background:${AP.WCOL[k]}">${k} of 3: ${(100 * by[k] / p).toFixed(0)}%</span>`).join(' ')}</p>` : ''}</div>`;
}
})();
