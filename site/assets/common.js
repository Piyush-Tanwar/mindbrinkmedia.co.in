/* Shared code: login/decryption, data, models, navigation, map drawing, seat checker. */
// an address like /ap-delimitation (no slash at the end) would make every file load from the wrong folder
if (!/\.html?$/i.test(location.pathname) && !location.pathname.endsWith('/')) location.replace(location.pathname + '/' + location.search + location.hash);
window.AP = (() => {
  const CFG = window.APCFG || {};
  const $ = (i) => document.getElementById(i);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fmt = (n) => n == null || isNaN(n) ? '–' : Math.round(n).toLocaleString('en-IN');
  const pct = (n, d = 1) => n == null || isNaN(n) ? '–' : (+n).toFixed(d) + '%';
  const sgn = (n, d = 1) => n == null || isNaN(n) ? '–' : (n > 0 ? '+' : '') + (+n).toFixed(d);
  const avg = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;

  // ---------- login + encrypted data ----------
  const ub = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const bu = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  let KEY = null;
  async function masterKey() {
    if (KEY) return KEY;
    const raw = sessionStorage.getItem('ap-k');
    if (!raw) return null;
    KEY = await crypto.subtle.importKey('raw', ub(raw), 'AES-GCM', false, ['decrypt']);
    return KEY;
  }
  async function gunzipText(buf) {
    const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).text();
  }
  const cache = {};
  function get(name) {
    if (cache[name]) return cache[name];
    cache[name] = (async () => {
      if (CFG.open) { const r = await fetch(name); if (!r.ok) throw new Error('Could not load ' + name); return r.json(); }
      const k = await masterKey(); if (!k) throw new Error('locked');
      const r = await fetch(name.replace(/\.json$/, '.enc')); if (!r.ok) throw new Error('Could not load ' + name);
      const buf = await r.arrayBuffer();
      const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: buf.slice(0, 12)}, k, buf.slice(12));
      return JSON.parse(await gunzipText(pt));
    })();
    return cache[name];
  }
  async function login(user, pass) {
    if (!window.crypto || !crypto.subtle) throw new Error('this page must be opened over https:// (secure connection)');
    const url = new URL('users.json', location.href).href;
    const r = await fetch(url, {cache: 'no-store'});
    if (!r.ok) throw new Error('users.json not found at ' + url);
    let U; try { U = await r.json(); } catch (e) { throw new Error('the file at ' + url + ' is not users.json (the site returned a web page instead)'); }
    const h = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user.trim().toLowerCase())));
    const u = U.users && U.users[h];
    if (!u) { console.warn('Sign-in: no such user name in', url, '(' + Object.keys(U.users || {}).length + ' users in file)'); return false; }
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
    const kek = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: ub(u.salt), iterations: U.iter, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    try {
      const raw = await crypto.subtle.decrypt({name: 'AES-GCM', iv: ub(u.iv)}, kek, ub(u.wk));
      sessionStorage.setItem('ap-k', bu(raw)); sessionStorage.setItem('ap-u', user.trim()); return true;
    } catch (e) { console.warn('Sign-in: user name found, password does not match'); return false; }
  }
  function logout() { sessionStorage.removeItem('ap-k'); sessionStorage.removeItem('ap-u'); location.href = 'index.html'; }
  const locked = () => !CFG.open && !sessionStorage.getItem('ap-k');
  function guard() { if (locked()) { location.replace('index.html'); return false; } return true; }

  // ---------- navigation ----------
  const PAGES = [['index.html', 'Summary'], ['plans.html', 'AC plans'], ['pcs.html', 'Parliament (PC)'], ['caste.html', 'Caste'], ['builder.html', 'AC builder & checker']];
  function nav(active) {
    const h = document.createElement('header'); h.className = 'apnav';
    h.innerHTML = `<div class="wrap"><span class="brand">AP Delimitation 2026</span><nav>${PAGES.map(([u, t]) => `<a href="${u}"${u === active ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>${CFG.open ? '' : '<button class="out" id="ap-out">Log out</button>'}</div>`;
    document.body.prepend(h);
    if (!CFG.open) $('ap-out').onclick = logout;
  }

  // ---------- election models ----------
  // votes = [Y14,A14,O14,Y19,A19,O19,Y24,A24,O24]
  const YRS = ['2014', '2019', '2024'];
  const bcut = () => +(localStorage.getItem('ap-bcut') || 1.5);
  function res(v, cut) {
    cut = cut ?? bcut();
    const yrs = [];
    for (let k = 0; k < 3; k++) {
      const Y = +v[3 * k] || 0, A = +v[3 * k + 1] || 0, O = +v[3 * k + 2] || 0, T = Y + A + O;
      if (T > 0) yrs.push({y: YRS[k], Y: 100 * Y / T, A: 100 * A / T, O: 100 * O / T, T, win: Y > A && Y > O ? 'YSRCP' : A > Y && A > O ? 'Alliance' : 'Others'});
    }
    if (!yrs.length) return null;
    const avgY = avg(yrs.map((d) => d.Y)), avgA = avg(yrs.map((d) => d.A)), avgO = avg(yrs.map((d) => d.O));
    const modelA = avgY > 50 ? 'YSRCP' : avgA > 50 ? 'Alliance' : 'Neutral';
    const bY = yrs.reduce((s, d) => s + (d.win === 'YSRCP' ? d.Y / 100 : 0), 0), bA = yrs.reduce((s, d) => s + (d.win === 'Alliance' ? d.A / 100 : 0), 0);
    const modelB = bY >= cut ? 'YSRCP' : bA >= cut ? 'Alliance' : 'Neutral';
    const m = yrs.map((d) => d.Y - d.A), mu = avg(m), sd = m.length > 1 ? Math.sqrt(m.reduce((s, x) => s + (x - mu) ** 2, 0) / (m.length - 1)) : 6;
    const pY = Phi(mu / Math.max(6, sd));
    const avgWin = avgY > avgA ? 'YSRCP' : 'Alliance';
    return {yrs, avgY, avgA, avgO, modelA, bY, bA, modelB, pY, avgWin, rec: yrs.filter((d) => d.win === 'YSRCP').length + '/' + yrs.length};
  }
  const Phi = (z) => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const sumVotes = (rows, f) => { const s = [0, 0, 0, 0, 0, 0, 0, 0, 0]; rows.forEach((r) => f(r).forEach((x, i) => s[i] += +x || 0)); return s; };
  const LC = {YSRCP: '#1f5fa8', Alliance: '#d99400', Neutral: '#8a939c', Others: '#7b8794'};
  const tag = (lab, pre) => `<span class="tag ${lab === 'YSRCP' ? 'Y' : lab === 'Alliance' ? 'A' : lab === 'Others' ? 'O' : 'N'}">${pre && lab !== 'Neutral' ? pre + ' ' : ''}${esc(lab)}</span>`;
  const leanTag = (lab) => tag(lab === 'Neutral' ? 'Neutral' : lab, 'Biased to');
  const safety = (p) => p >= .85 ? ['Safe YSRCP', 'Y'] : p >= .6 ? ['Leans YSRCP', 'Y'] : p > .4 ? ['Toss-up', 'N'] : p > .15 ? ['Leans Alliance', 'A'] : ['Safe Alliance', 'A'];
  // wasted votes (2-party, 3-election average): positive gap = map wastes more YSRCP votes (helps Alliance)
  function wasted(list) {
    let wy = 0, wa = 0, tot = 0;
    list.forEach((v) => { const Y = v[0] + v[3] + v[6], A = v[1] + v[4] + v[7], T = Y + A; if (!T) return; const need = T / 2;
      if (Y > A) { wy += Y - need; wa += A; } else { wa += A - need; wy += Y; } tot += T; });
    return tot ? 100 * (wy - wa) / tot : 0;
  }

  // ---------- map helpers ----------
  function projFor(features, W = 820) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    features.forEach((f) => walk(f.geometry, ([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }));
    const k = Math.cos((y0 + y1) / 2 * Math.PI / 180), sc = W / ((x1 - x0) * k);
    const P = ([x, y]) => [((x - x0) * k * sc), ((y1 - y) * sc)];
    return {P, W, H: (y1 - y0) * sc, pt: (p) => P(p).map((v) => v.toFixed(1)).join(',')};
  }
  function walk(g, fn) { if (!g) return; const c = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : g.type === 'MultiLineString' ? [g.coordinates] : g.type === 'LineString' ? [[g.coordinates]] : []; c.forEach((p) => p.forEach((r) => r.forEach(fn))); }
  function pathOf(g, pr) { if (!g) return ''; let s = ''; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; polys.forEach((p) => p.forEach((r) => { s += 'M' + r.map(pr.pt).join('L') + 'Z'; })); return s; }
  function linesOf(m, pr) { return (m.coordinates || []).map((l) => 'M' + l.map(pr.pt).join('L')).join(''); }
  function centroid(g, pr) { let sx = 0, sy = 0, n = 0, best = null, ba = -1;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    polys.forEach((p) => { const r = p[0]; let a = 0, cx = 0, cy = 0; for (let i = 0; i < r.length - 1; i++) { const [x1, y1] = r[i], [x2, y2] = r[i + 1], c = x1 * y2 - x2 * y1; a += c; cx += (x1 + x2) * c; cy += (y1 + y2) * c; } a /= 2; if (Math.abs(a) > ba && a) { ba = Math.abs(a); best = [cx / (6 * a), cy / (6 * a)]; } });
    return best ? pr.P(best) : null; }
  const PAL = ['#8fb8e8', '#f7c38b', '#a8d8a0', '#f2a6a6', '#c7b3e3', '#d9b99b', '#f3bde0', '#9fe0e6', '#e3e39a', '#b7bde8', '#c9dd9b', '#e8cf9e', '#e0a9a6', '#d7a9cf'];
  function tip() { let t = document.querySelector('.tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; document.body.append(t); } return {show: (e, h) => { t.innerHTML = h; t.style.display = 'block'; t.style.left = Math.min(innerWidth - 310, e.clientX + 14) + 'px'; t.style.top = (e.clientY + 14) + 'px'; }, hide: () => t.style.display = 'none'}; }
  // sequential colour for a share 0..max
  const seq = (x, max, hue = 212) => x == null ? '#e3e6ea' : `hsl(${hue} 60% ${Math.round(94 - 58 * Math.min(1, x / max))}%)`;

  // ---------- seat checker (works on village indices of builder.json) ----------
  // V row (26: on the state's outer edge = coast or state border): [vid, newDist, mandal, village, ac2008, pop, sc, st, lon, lat, Y14, A14, T14, Y19, A19, T19, Y24, A24, T24, ...,22: neighbours, 23: oldDist, 24: booth]
  function checkSeat(ixs, B, opts = {}) {
    const V = B.v, ix = [...ixs]; if (!ix.length) return null;
    let pop = 0, sc = 0, st = 0; const votes = [0, 0, 0, 0, 0, 0, 0, 0, 0], dm = {}, mand = new Map();
    ix.forEach((i) => { const v = V[i]; pop += v[5]; sc += v[6]; st += v[7]; dm[v[1]] = (dm[v[1]] || 0) + v[5];
      for (let k = 0; k < 3; k++) { votes[3 * k] += v[10 + 3 * k]; votes[3 * k + 1] += v[11 + 3 * k]; votes[3 * k + 2] += v[12 + 3 * k] - v[10 + 3 * k] - v[11 + 3 * k]; }
      const mk = v[1] + '|' + v[2]; mand.set(mk, (mand.get(mk) || 0) + 1); });
    const dev = 100 * (pop / B.avg - 1), dists = Object.keys(dm).map(Number);
    const S = new Set(ix), seen = new Set(), comps = [];
    for (const s of ix) { if (seen.has(s)) continue; const q = [s], c = [s]; seen.add(s); while (q.length) { const x = q.pop(); for (const n of V[x][22]) if (S.has(n) && !seen.has(n)) { seen.add(n); q.push(n); c.push(n); } } comps.push(c); }
    const kx = 111.32 * Math.cos(15.5 * Math.PI / 180), ky = 110.57, sm = (c) => c.length > 300 ? c.filter((_, k) => k % Math.ceil(c.length / 300) === 0) : c;
    const dmin = (a, b) => { let m = 1e9, pi = -1, pj = -1; for (const i of sm(a)) for (const j of sm(b)) { const d = Math.hypot((V[i][8] - V[j][8]) * kx, (V[i][9] - V[j][9]) * ky); if (d < m) { m = d; pi = i; pj = j; } }
      if (m > 8) return m; const mx = (V[pi][8] + V[pj][8]) / 2, my = (V[pi][9] + V[pj][9]) / 2, r = m / 2 * .9;
      for (let k = 0; k < V.length; k++) { if (S.has(k)) continue; const v = V[k]; if (Math.abs(v[9] - my) * ky > r || Math.abs(v[8] - mx) * kx > r) continue; if (Math.hypot((v[8] - mx) * kx, (v[9] - my) * ky) < r) return 99; } return m; };
    let grp = comps.slice(), gapKm = 0, merged = true;
    while (merged && grp.length > 1) { merged = false; outer: for (let x = 0; x < grp.length; x++) for (let y = x + 1; y < grp.length; y++) { const d = dmin(grp[x], grp[y]); if (d <= 8) { gapKm = Math.max(gapKm, d); grp[x] = grp[x].concat(grp[y]); grp.splice(y, 1); merged = true; break outer; } } }
    let encl = 0, enclPop = 0; const doneE = new Set();
    for (const s of ix) for (const n of V[s][22]) { if (S.has(n) || doneE.has(n)) continue; const q = [n], c = [n], vis = new Set([n]); let open = false;
      if (V[n][26]) open = true;
      while (q.length && !open) { const x = q.pop(); if (!V[x][22].length || V[x][26]) { open = true; break; } for (const m of V[x][22]) { if (S.has(m) || vis.has(m)) continue; vis.add(m); q.push(m); c.push(m); if (c.length > 250) { open = true; break; } } }
      c.forEach((x) => doneE.add(x)); if (!open && c.reduce((t, x) => t + V[x][5], 0) >= 0.9 * B.avg) open = true; // a pocket big enough to be its own seat is not cut off
      if (!open) { encl += c.length; enclPop += c.reduce((t, x) => t + V[x][5], 0); } }
    const Pp = ix.map((i) => [V[i][8] * kx, V[i][9] * ky]); let span = 0; const smp = Pp.length > 500 ? Pp.filter((_, k) => k % Math.ceil(Pp.length / 500) === 0) : Pp;
    for (let i = 0; i < smp.length; i++) for (let j = i + 1; j < smp.length; j++) { const d = Math.hypot(smp[i][0] - smp[j][0], smp[i][1] - smp[j][1]); if (d > span) span = d; }
    const d0 = +Object.entries(dm).sort((a, b) => b[1] - a[1])[0][0], dn = B.D[d0], scp = 100 * sc / pop, stp = 100 * st / pop;
    const likely = stp >= B.st_min ? 'Likely ST' : (B.sc_min[dn] != null && scp >= B.sc_min[dn]) ? 'Likely SC' : (B.sc_min[dn] != null && scp >= B.sc_min[dn] - 2) ? 'Possible SC' : 'General';
    const tot = {}; if (opts.mandTotals) opts.mandTotals.forEach((c, k) => tot[k] = c);
    const splitM = [...mand.entries()].filter(([mk, c]) => c < (opts.mandTotals ? opts.mandTotals.get(mk) : c)).length;
    return {n: ix.length, pop, sc, st, dev, dists, parts: grp.length, strictParts: comps.length, gapKm, encl, enclPop, span, scp, stp, votes, r: res(votes), likely, d0,
      mands: [...mand.keys()].map((k) => k.split('|')[1]), splitM};
  }
  let MT = null;
  function mandTotals(B) { if (MT) return MT; MT = new Map(); B.v.forEach((v) => { const k = v[1] + '|' + v[2]; MT.set(k, (MT.get(k) || 0) + 1); }); return MT; }
  function checkList(c, B, reserved) {
    const L = [], ad = Math.abs(c.dev);
    L.push([ad <= 10 ? 'g' : 'r', ad <= 10 ? '✓' : '✗', `Population ${fmt(c.pop)} (${sgn(c.dev)}% from the average ${fmt(B.avg)}) ${ad <= 10 ? 'is within ±10%' : 'is outside ±10%: ' + (c.dev > 0 ? 'too big' : 'too small')}`]);
    L.push(c.parts > 1 ? ['r', '✗', `Not connected: ${c.parts} separate pieces`] : c.strictParts > 1 ? ['w', '!', `Pieces touch only across a gap of ${c.gapKm.toFixed(1)} km (forest, river or missing map shape)`] : ['g', '✓', 'One connected piece']);
    L.push(c.encl ? ['r', '✗', `Surrounds ${c.encl} village${c.encl > 1 ? 's' : ''} (${fmt(c.enclPop)} people) not in it`] : ['g', '✓', 'Leaves no village cut off inside it']);
    L.push([c.dists.length === 1 ? 'g' : 'r', c.dists.length === 1 ? '✓' : '✗', c.dists.length === 1 ? 'Inside one district (' + B.D[c.dists[0]] + ')' : 'Crosses a district boundary (' + c.dists.map((d) => B.D[d]).join(', ') + ')']);
    const sp = c.span; L.push([sp <= B.spanP[0] ? 'g' : sp <= B.spanP[1] ? 'w' : 'r', sp <= B.spanP[0] ? '✓' : '!', `Longest distance across the seat ${sp.toFixed(0)} km${sp > B.spanP[1] ? ': longer than almost every fair seat' : sp > B.spanP[0] ? ': longer than 9 in 10 fair seats' : ''}`]);
    L.push(['g', '•', `${c.mands.length} mandals, ${c.splitM} of them split`]);
    L.push([reserved || c.likely === 'General' ? 'g' : 'w', '•', `${reserved ? 'Reserved ' + reserved + ' in this plan · ' : ''}${reserved ? '' : c.likely + ' · '}SC ${c.scp.toFixed(1)}%, ST ${c.stp.toFixed(1)}%`]);
    return L;
  }
  function modelLines(r) {
    if (!r) return '<li><span class="i">–</span><span>No polling booth inside: no result of its own.</span></li>';
    return `<li><span class="i">A</span><span>Model A: ${leanTag(r.modelA)} <span class="note">(average YSRCP ${pct(r.avgY)}, Alliance ${pct(r.avgA)}; above 50% = biased)</span></span></li>` +
      `<li><span class="i">B</span><span>Model B: ${leanTag(r.modelB)} <span class="note">(score YSRCP ${r.bY.toFixed(2)}, Alliance ${r.bA.toFixed(2)}; ${bcut()} or more = biased)</span></span></li>`;
  }
  function yearTable(r) {
    if (!r) return '<p class="note">No polling booth of its own.</p>';
    return `<table><thead><tr><th>Year</th><th class="n">YSRCP</th><th class="n">Alliance</th><th class="n">Others</th><th>Winner</th></tr></thead><tbody>${r.yrs.map((d) => `<tr><td>${d.y}</td><td class="n">${pct(d.Y)}</td><td class="n">${pct(d.A)}</td><td class="n">${pct(d.O)}</td><td>${tag(d.win)}</td></tr>`).join('')}<tr><td><b>Average</b></td><td class="n"><b>${pct(r.avgY)}</b></td><td class="n"><b>${pct(r.avgA)}</b></td><td class="n"><b>${pct(r.avgO)}</b></td><td>${tag(r.avgWin)}</td></tr></tbody></table>`;
  }
  function casteBars(top, cat, M, n = 10) {
    if (!top) return '';
    const mx = Math.max(...top.map((t) => t[1]), 1);
    return `<div class="bars">${top.slice(0, n).map(([g, p]) => `<div><span>${esc(M.castes[g])} <small class="note">${M.castecat[g]}</small></span><span class="b" style="width:${(100 * p / mx).toFixed(1)}%"></span><em>${p.toFixed(1)}%</em></div>`).join('')}</div>` +
      (cat ? `<p class="note" style="margin-top:6px">By category: BC ${pct(cat.BC)} · SC ${pct(cat.SC)} · ST ${pct(cat.ST)} · OC ${pct(cat.OC)}${cat.NA > 0.5 ? ' · other/not stated ' + pct(cat.NA) : ''}</p>` : '');
  }
  function sortable(tbl, rows, cols, render) {
    let key = null, dir = 1;
    tbl.querySelector('thead').onclick = (e) => { const th = e.target.closest('th[data-k]'); if (!th) return; const k = th.dataset.k; dir = key === k ? -dir : 1; key = k;
      const c = cols[k]; rows.sort((a, b) => { const x = c(a), y = c(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; }); render(); };
  }
  const csv = (rows) => rows.map((r) => r.map((x) => { const s = String(x ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');
  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], {type: 'text/csv'})); a.download = name; a.click(); }

  // plan verdict: seats YSRCP leads on the 3-election average, against the range of Ranks 1-6
  const favours = (w, lo, hi) => w > hi ? 'YSRCP' : w < lo ? 'Alliance' : 'Neutral';
  const favTag = (l) => l === 'Neutral' ? tag('Neutral') : tag(l, 'Favours');
  const PACK = 'Model A and B mark single seats where one side is very strong. A map drawn to help one party packs the other party\'s voters into a few very strong seats, so a plan that helps YSRCP can have <i>more</i> seats biased to the Alliance, and the other way round. Who a plan favours is therefore judged by seats won on the 3-election average, against the range of Ranks 1–6.';
  return {favours, favTag, PACK, CFG, $, esc, fmt, pct, sgn, avg, get, login, logout, guard, locked, nav, res, bcut, sumVotes, LC, tag, leanTag, safety, wasted, Phi,
    projFor, pathOf, linesOf, centroid, walk, PAL, tip, seq, checkSeat, mandTotals, checkList, modelLines, yearTable, casteBars, sortable, csv, download};
})();
