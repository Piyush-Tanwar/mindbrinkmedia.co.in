(() => {
if (!AP.guard()) return;
AP.nav('caste.html');
const {$, esc, fmt, pct} = AP;
const T = AP.tip();
let M, ACS, PCS, B, VP, VC, STATE;
const S = {plan: 'R1', dist: '', lvl: 'ac', caste: 'top', sel: null};
const GEO = {};
Promise.all(['meta', 'acs', 'pcs', 'builder', 'vplans', 'vcaste'].map((n) => AP.get(`data/${n}.json`)).concat([AP.get('geo/state.json')]))
  .then(([m, a, p, b, vp, vc, st]) => { M = m; ACS = a; PCS = p; B = b; VP = vp; VC = vc; STATE = st; draw(); })
  .catch((e) => $('view').innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

const NG = () => M.castes.length;
const real = (g) => !M.castes[g].startsWith('Other');
const CPAL = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#17becf', '#bcbd22', '#7f7f7f', '#393b79', '#e7ba52', '#637939', '#ad494a', '#7b4173', '#9ecae1', '#fdae6b', '#a1d99b', '#fc9272', '#bcbddc', '#c49c94', '#f7b6d2', '#9edae5', '#dbdb8d', '#000000', '#6b6ecf', '#e7969c', '#8ca252', '#b5cf6b', '#cedb9c', '#843c39', '#d6616b', '#a55194', '#ce6dbd', '#de9ed6'];
const val = (vec, c) => c.startsWith('cat:') ? vec.reduce((s, x, g) => s + (M.castecat[g] === c.slice(4) ? x : 0), 0) : vec[+c];
const cname = (c) => c === 'top' ? 'Largest caste' : c.startsWith('cat:') ? 'All ' + c.slice(4) : M.castes[+c];
const top5 = (v) => v.map((x, g) => [g, x]).filter(([g]) => real(g)).sort((a, b) => b[1] - a[1]).slice(0, 5);
// caste vector (%) for each unit: key(i) gives the unit of village i
function vectors(idx, key) {
  const acc = new Map(), pops = new Map();
  idx.forEach((i) => { const k = key(i); if (k == null) return; const row = VC.rows[VC.v[i]], p = B.v[i][5]; let a = acc.get(k); if (!a) { a = new Float64Array(NG()); acc.set(k, a); pops.set(k, 0); }
    for (let g = 0; g < a.length; g++) a[g] += p * row[g] / 1000; pops.set(k, pops.get(k) + p); });
  const out = new Map(); acc.forEach((a, k) => { const t = a.reduce((s, x) => s + x, 0) || 1; out.set(k, {v: Array.from(a, (x) => 100 * x / t), pop: pops.get(k)}); });
  return out;
}
const ALLIX = () => B.v.map((_, i) => i);
const DIXc = {}; const dix = (d) => DIXc[d] || (DIXc[d] = B.v.map((v, i) => B.D[v[1]] === d ? i : -1).filter((i) => i >= 0));

async function draw() {
  if (S.dist && S.lvl === 'pc') S.lvl = 'ac'; if (!S.dist && S.lvl === 'm') S.lvl = 'ac';
  const opts = `<option value="top">All castes: largest in each</option>` + ['cat:BC', 'cat:SC', 'cat:ST', 'cat:OC'].map((c) => `<option value="${c}">${cname(c)} (category)</option>`).join('') +
    M.castes.map((n, g) => real(g) ? `<option value="${g}">${esc(n)} (${M.castecat[g]})</option>` : '').join('');
  const lv = S.dist ? [['ac', 'ACs'], ['m', 'Mandals']] : [['ac', 'ACs'], ['pc', 'PCs']];
  $('view').innerHTML = `<div class="bar"><label class="fld"><span>Plan</span><select id="cp">${M.plans.map((p) => `<option value="${p.key}">${esc(p.label)}</option>`).join('')}</select></label>
  <label class="fld"><span>District</span><select id="cd"><option value="">Whole state</option>${M.districts.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
  <div class="fld"><span>Show</span><div class="seg" id="cl">${lv.map(([k, t]) => `<button data-v="${k}" aria-pressed="${k === S.lvl}">${t}</button>`).join('')}</div></div>
  <label class="fld"><span>Colour the map by</span><select id="cc">${opts}</select></label></div>
  <div class="grid2"><div><svg class="map" id="map"></svg><div class="legend" id="leg"></div></div><div class="card" id="det"><p class="note">Hover over the map for the five largest castes; click for the full list.</p></div></div>
  <section class="sec"><h2 id="th"></h2><p class="note">Click a column heading to sort. <button class="btn" id="dl" style="min-height:32px">Download CSV (all castes)</button></p><div class="tbl"><table id="tbl"></table></div></section>`;
  $('cp').value = S.plan; $('cc').value = S.caste; $('cd').value = S.dist;
  $('cp').onchange = () => { S.plan = $('cp').value; S.sel = null; draw(); };
  $('cd').onchange = () => { S.dist = $('cd').value; S.sel = null; draw(); };
  $('cc').onchange = () => { S.caste = $('cc').value; draw(); };
  $('cl').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.lvl = b.dataset.v; S.sel = null; draw(); } };
  $('cp').disabled = S.lvl === 'm';

  // units, their caste mix and names
  const acName = {}; ACS[S.plan].forEach((r) => acName[r[0]] = r);
  const pcName = {}; PCS[S.plan].forEach((r) => pcName[r[0]] = r);
  const acpc = {}; ACS[S.plan].forEach((r) => acpc[r[0]] = r[10]);
  const idx = S.dist ? dix(S.dist) : ALLIX();
  const key = S.lvl === 'm' ? (i) => B.v[i][2] : S.lvl === 'pc' ? (i) => acpc[VP[S.plan][i]] : (i) => VP[S.plan][i];
  const U = vectors(idx, key);
  const label = (k) => S.lvl === 'm' ? `${k} mandal` : S.lvl === 'pc' ? `PC ${k}. ${pcName[k]?.[1] || ''}` : `AC ${k}. ${acName[k]?.[1] || ''}`;
  const resv = (k) => S.lvl === 'ac' ? acName[k]?.[2] : S.lvl === 'pc' ? pcName[k]?.[2] : '';
  const largest = (k) => top5(U.get(k).v)[0];
  const vals = [...U.values()].map((u) => val(u.v, S.caste === 'top' ? 'cat:BC' : S.caste)), mx = Math.max(...vals, 1);
  const lg = new Map(); [...U.keys()].forEach((k) => { const g = largest(k)[0]; lg.set(g, (lg.get(g) || 0) + 1); });
  const ccol = new Map(); [...lg.entries()].sort((a, b) => b[1] - a[1]).forEach(([g], j) => ccol.set(g, CPAL[j % CPAL.length]));
  const colour = (k) => { const u = U.get(k); if (!u) return '#e3e6ea'; return S.caste === 'top' ? ccol.get(largest(k)[0]) : AP.seq(val(u.v, S.caste), mx); };

  // map geometry
  let topo, obj, ukey;
  if (S.dist) { const d = M.districts.find((x) => x.name === S.dist); topo = GEO[d.slug] || (GEO[d.slug] = await AP.get(`geo/d/${d.slug}.json`)); obj = topo.objects.v; ukey = (g) => key(g.properties.i); }
  else { topo = STATE; obj = STATE.objects['ac_' + S.plan]; ukey = S.lvl === 'pc' ? (g) => acpc[g.properties['ac_' + S.plan]] : (g) => g.properties['ac_' + S.plan]; }
  const fsAll = topojson.feature(topo, obj).features, pr = AP.projFor(fsAll);
  $('map').setAttribute('viewBox', `-8 -8 ${pr.W + 16} ${pr.H + 16}`);
  const groups = new Map(); obj.geometries.forEach((g) => { const k = ukey(g); if (k == null) return; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
  let html = '', lab = '';
  groups.forEach((gs, k) => { const g = topojson.merge(topo, gs);
    html += `<path class="f" data-k="${esc(k)}" d="${AP.pathOf(g, pr)}" fill="${colour(k)}" stroke="#fff" stroke-width="${S.sel === String(k) ? 3 : .6}"/>`;
    if (S.lvl !== 'm' || S.dist) { const c = AP.centroid(g, pr); if (c) lab += `<text x="${c[0].toFixed(1)}" y="${c[1].toFixed(1)}" text-anchor="middle" style="font-size:${S.dist ? 10 : 6}px;stroke-width:2px">${S.lvl === 'm' ? esc(String(k)).slice(0, 14) : k}</text>`; } });
  const outline = S.dist ? '' : `<path d="${AP.linesOf(topojson.mesh(STATE, STATE.objects.district, (a, b) => a !== b), pr)}" fill="none" stroke="#333" stroke-width=".8"/>`;
  $('map').innerHTML = html + outline + lab;
  $('leg').innerHTML = S.caste === 'top' ? [...ccol.entries()].map(([g, c]) => `<span><i style="background:${c}"></i>${esc(M.castes[g])} (${lg.get(g)})</span>`).join('') :
    `<span>${esc(cname(S.caste))}:</span>` + [0, .25, .5, .75, 1].map((q) => `<span><i style="background:${AP.seq(q * mx, mx)}"></i>${(q * mx).toFixed(0)}%</span>`).join('');
  const kOf = (p) => { const raw = p.dataset.k; return S.lvl === 'm' ? raw : +raw; };
  $('map').onmousemove = (e) => { const p = e.target.closest('path.f'); if (!p) return T.hide(); const k = kOf(p), u = U.get(k); if (!u) return T.hide();
    T.show(e, `<b>${esc(label(k))}</b>${resv(k) ? ' (' + resv(k) + ')' : ''}<br>${top5(u.v).map(([g, x]) => `${esc(M.castes[g])}: ${x.toFixed(1)}%`).join('<br>')}${S.caste !== 'top' ? `<br><i>${esc(cname(S.caste))}: ${pct(val(u.v, S.caste))}</i>` : ''}`); };
  $('map').onmouseleave = () => T.hide();
  $('map').onclick = (e) => { const p = e.target.closest('path.f'); if (p) { S.sel = p.dataset.k; draw(); } };
  // detail
  if (S.sel != null && U.get(S.lvl === 'm' ? S.sel : +S.sel)) { const k = S.lvl === 'm' ? S.sel : +S.sel, u = U.get(k), cat = {};
    ['BC', 'SC', 'ST', 'OC', 'NA'].forEach((c) => cat[c] = val(u.v, 'cat:' + c));
    const all = u.v.map((x, g) => [g, x]).filter(([, x]) => x >= 0.5).sort((a, b) => b[1] - a[1]);
    $('det').innerHTML = `<h2>${esc(label(k))} ${resv(k) ? `<span class="tag res">${resv(k)}</span>` : ''}</h2><p class="note">${fmt(u.pop)} people (Census 2011)</p>${AP.casteBars(all, cat, M, 30)}`; }
  // table
  const rows = [...U.entries()].map(([k, u]) => ({k, u}));
  $('th').textContent = `${S.lvl === 'm' ? 'Mandals' : S.lvl === 'pc' ? 'PCs' : 'ACs'}${S.dist ? ' in ' + S.dist : ''} (${rows.length})`;
  const colLab = S.caste === 'top' ? 'Largest caste' : cname(S.caste);
  const cols = {k: (o) => S.lvl === 'm' ? o.k : +o.k, pop: (o) => o.u.pop, sel: (o) => S.caste === 'top' ? largest(o.k)[1] : val(o.u.v, S.caste), BC: (o) => val(o.u.v, 'cat:BC'), SC: (o) => val(o.u.v, 'cat:SC'), ST: (o) => val(o.u.v, 'cat:ST'), OC: (o) => val(o.u.v, 'cat:OC')};
  rows.sort((a, b) => (cols.k(a) > cols.k(b) ? 1 : -1));
  const render = () => $('tbl').querySelector('tbody').innerHTML = rows.map(({k, u}) => { const t = top5(u.v);
    return `<tr class="click ${String(k) === String(S.sel) ? 'sel' : ''}" data-k="${esc(k)}"><td><b>${esc(label(k))}</b>${resv(k) ? ` <span class="tag res">${resv(k)}</span>` : ''}</td><td class="n">${fmt(u.pop)}</td><td>${t.map(([g, x]) => `<span class="pill">${esc(M.castes[g])} ${x.toFixed(1)}%</span>`).join(' ')}</td><td class="n">${pct(val(u.v, 'cat:BC'))}</td><td class="n">${pct(val(u.v, 'cat:SC'))}</td><td class="n">${pct(val(u.v, 'cat:ST'))}</td><td class="n">${pct(val(u.v, 'cat:OC'))}</td></tr>`; }).join('');
  $('tbl').innerHTML = `<thead><tr><th data-k="k">${S.lvl === 'm' ? 'Mandal' : S.lvl === 'pc' ? 'PC' : 'AC'}</th><th class="n" data-k="pop">People</th><th>Five largest castes</th><th class="n" data-k="BC">BC</th><th class="n" data-k="SC">SC</th><th class="n" data-k="ST">ST</th><th class="n" data-k="OC">OC</th></tr></thead><tbody></tbody>`;
  AP.sortable($('tbl'), rows, cols, render); render();
  $('tbl').querySelector('tbody').onclick = (e) => { const tr = e.target.closest('tr[data-k]'); if (tr) { S.sel = tr.dataset.k; draw(); } };
  $('dl').onclick = () => AP.download(`Caste_${S.lvl === 'm' ? 'Mandals' : S.lvl.toUpperCase()}_${S.plan}${S.dist ? '_' + S.dist : ''}.csv`, AP.csv([[S.lvl === 'm' ? 'Mandal' : 'No', 'Name', 'Reserved', 'Population 2011', ...M.castes.map((n) => n + ' %')]].concat(rows.map(({k, u}) => [k, S.lvl === 'm' ? k : (S.lvl === 'pc' ? pcName[k]?.[1] : acName[k]?.[1]), resv(k) || '', u.pop, ...u.v.map((x) => x.toFixed(2))]))));
}
})();
