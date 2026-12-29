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
  // ---------- party count: TDP + JSP + BJP together, or TDP alone ----------
  const MODE = (() => { try { return localStorage.getItem('ap-party') === 'tdp' ? 'tdp' : 'all'; } catch (e) { return 'all'; } })();
  // votes [Y,A,O]x3 -> [Y,TDP,others incl. JSP and BJP]x3, using TDP's own votes t=[T14,T19,T24]
  const conv9 = (v, t) => { if (!v || !t) return v; const o = v.slice(); for (let k = 0; k < 3; k++) { const tot = (+v[3 * k] || 0) + (+v[3 * k + 1] || 0) + (+v[3 * k + 2] || 0); o[3 * k + 1] = t[k]; o[3 * k + 2] = Math.max(0, tot - (+v[3 * k] || 0) - t[k]); } return o; };
  function toTDP(name, d) {
    const f = name.split('/').pop();
    if (f === 'meta.json') { if (d.base_tdp) d.base = d.base_tdp; d.newA = []; }
    else if (f === 'acs.json') Object.values(d).forEach((rows) => rows.forEach((r) => { r[9] = conv9(r[9], r[15]); r[14] = null; }));
    else if (f === 'pcs.json') Object.values(d).forEach((rows) => rows.forEach((r) => { r[8] = conv9(r[8], r[13]); }));
    else if (f === 'builder.json') { d.ref08 = null; d.v.forEach((x) => { const t = x[27]; if (!t) return; const s = [];
      for (let k = 0; k < 3; k++) { x[11 + 3 * k] = t[k]; const T = +x[12 + 3 * k] || 0; if (T > 0) s.push([100 * (+x[10 + 3 * k] || 0) / T, 100 * t[k] / T]); }
      if (Array.isArray(x[25]) && s.length) x[25] = [avg(s.map((q) => q[0])), avg(s.map((q) => q[1]))]; }); }
    return d;
  }
  const cache = {};
  function get(name) {
    if (cache[name]) return cache[name];
    cache[name] = (async () => {
      if (CFG.open) { const r = await fetch(name + '?v=' + VERSION); if (!r.ok) throw new Error('Could not load ' + name); const d = await r.json(); return MODE === 'tdp' ? toTDP(name, d) : d; }
      const k = await masterKey(); if (!k) throw new Error('locked');
      const r = await fetch(name.replace(/\.json$/, '.enc') + '?v=' + VERSION); if (!r.ok) throw new Error('Could not load ' + name);
      const buf = await r.arrayBuffer();
      const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: buf.slice(0, 12)}, k, buf.slice(12));
      const d = JSON.parse(await gunzipText(pt)); return MODE === 'tdp' ? toTDP(name, d) : d;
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

  // in TDP-alone mode every "Alliance" on the page reads "TDP"
  function relabel() {
    const fix = (n) => { let t = n.nodeValue; if (!/Alliance|TDP \+ JSP \+ BJP in all three years/.test(t)) return;
      t = t.replace(/ ?= ?TDP \+ JSP \+ BJP in all three years\.?/g, ' = TDP alone (JSP and BJP count with other parties).').replace(/Alliance/g, 'TDP'); if (t !== n.nodeValue) n.nodeValue = t; };
    const walk = (root) => { if (root.nodeType === 3) return fix(root); if (root.nodeType !== 1 || root.closest?.('[data-keep]') || /^(SCRIPT|STYLE)$/.test(root.tagName)) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (!n.parentElement?.closest('[data-keep]')) fix(n);
      root.querySelectorAll?.('option').forEach((o) => { if (/Alliance/.test(o.textContent)) o.textContent = o.textContent.replace(/Alliance/g, 'TDP'); }); };
    walk(document.body); new MutationObserver((ms) => ms.forEach((m) => { m.addedNodes.forEach(walk); if (m.type === 'characterData') fix(m.target); })).observe(document.body, {childList: true, subtree: true, characterData: true});
  }
  // ---------- navigation ----------
  const PAGES = [['index.html', 'Summary'], ['plans.html', 'AC plans'], ['caste.html', 'Caste'], ['heatmap.html', 'Heatmaps'], ['builder.html', 'AC builder & checker']];
  const VERSION = '29 Dec 2026 c';
  function nav(active) {
    const h = document.createElement('header'); h.className = 'apnav';
    h.innerHTML = `<div class="wrap"><span class="brand">AP Delimitation 2026 <small style="font-weight:500;opacity:.65;font-size:11px">v ${VERSION}</small></span><nav>${PAGES.map(([u, t]) => `<a href="${u}"${u === active ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>${CFG.open ? '' : '<button class="out" id="ap-out">Log out</button>'}</div>`;
    document.body.prepend(h);
    if (!CFG.open) $('ap-out').onclick = logout;
    const bar = document.createElement('div'); bar.className = 'apparty'; bar.dataset.keep = '1';
    bar.innerHTML = `<div class="wrap"><span>Count the opposition to YSRCP as:</span><div class="seg"><button data-m="all" aria-pressed="${MODE === 'all'}">TDP + JSP + BJP (alliance)</button><button data-m="tdp" aria-pressed="${MODE === 'tdp'}">TDP alone</button></div>${MODE === 'tdp' ? '<span class="note">JSP and BJP count with other parties. 2014: BJP\'s 10 own seats count as BJP; 2024: no TDP votes in JSP\'s 21 and BJP\'s 10 seats.</span>' : '<span class="note">2014, 2019 and 2024: votes of TDP, JSP and BJP added together.</span>'}</div>`;
    h.after(bar);
    bar.onclick = (e) => { const b = e.target.closest('button[data-m]'); if (!b || b.dataset.m === MODE) return; try { localStorage.setItem('ap-party', b.dataset.m); } catch (er) {} location.reload(); };
    if (MODE === 'tdp') relabel();
  }

  // ---------- election models ----------
  // votes = [Y14,A14,O14,Y19,A19,O19,Y24,A24,O24]
  const YRS = ['2014', '2019', '2024'];
  const C_HI = 0.70, C_LO = 0.40;
  const cFmt = (x) => x == null ? '–' : (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2);
  const bcut = () => +(localStorage.getItem('ap-bcut') || 1.5);
  // ref = shares of the same villages under their existing (2008) seats: [Y14,A14,Y19,A19,Y24,A24] in %
  // With ref, Model A compares the new seat with those old seats (±2 points = neutral; biased = a party gains and now leads).
  function res(v, cut, ref) {
    cut = cut ?? bcut();
    const yrs = [];
    for (let k = 0; k < 3; k++) {
      const Y = +v[3 * k] || 0, A = +v[3 * k + 1] || 0, O = +v[3 * k + 2] || 0, T = Y + A + O;
      if (T > 0) yrs.push({y: YRS[k], Y: 100 * Y / T, A: 100 * A / T, O: 100 * O / T, T, win: Y >= A ? 'YSRCP' : 'Alliance'});   // 'others' are many small parties added together, never one winner
    }
    if (!yrs.length) return null;
    const avgY = avg(yrs.map((d) => d.Y)), avgA = avg(yrs.map((d) => d.A)), avgO = avg(yrs.map((d) => d.O));
    const modelA0 = avgY > 50 ? 'YSRCP' : avgA > 50 ? 'Alliance' : 'Neutral';
    let modelA = modelA0, R = null;
    if (ref) {
      const rY = avg([ref[0], ref[2], ref[4]]), rA = avg([ref[1], ref[3], ref[5]]), dY = avgY - rY, dA = avgA - rA, nl = avgY - avgA, ol = rY - rA;
      let moved = false;
      if (Math.abs(dY) <= 2 && Math.abs(dA) <= 2) modelA = 'Neutral';
      else if (nl > 0 && ol <= 0 && dY > 0) modelA = 'YSRCP';
      else if (nl <= 0 && ol > 0 && dA > 0) modelA = 'Alliance';
      else { modelA = 'Neutral'; moved = true; }
      R = {rY, rA, dY, dA, moved, oldLead: ol > 0 ? 'YSRCP' : 'Alliance', yrs: [0, 1, 2].map((k) => ({Y: ref[2 * k], A: ref[2 * k + 1]}))};
    }
    const bY = yrs.reduce((s, d) => s + (d.win === 'YSRCP' ? d.Y / 100 : 0), 0), bA = yrs.reduce((s, d) => s + (d.win === 'Alliance' ? d.A / 100 : 0), 0);
    const modelB = bY >= cut ? 'YSRCP' : bA >= cut ? 'Alliance' : 'Neutral';
    const m = yrs.map((d) => d.Y - d.A), mu = avg(m), sd = m.length > 1 ? Math.sqrt(m.reduce((s, x) => s + (x - mu) ** 2, 0) / (m.length - 1)) : 6;
    const pY = Phi(mu / Math.max(6, sd));
    const avgWin = avgY > avgA ? 'YSRCP' : 'Alliance';
    // Model C score = sum of YSRCP's margins (as fractions) over 2014, 2019, 2024 + YSRCP's win rate (0 to 1).
    // Runs from about -0.9 to +2.2. 0.70 or more = leans YSRCP; 0.40 or less = leans Alliance; in between = neutral.
    const wY = yrs.filter((d) => d.win === 'YSRCP').length, nY = yrs.length, wins = nY ? Math.round(3 * wY / nY) : null;
    const cScore = nY ? yrs.reduce((s, d) => s + (d.Y - d.A) / 100, 0) * 3 / nY + wY / nY : null;
    const modelC = cScore == null ? 'Neutral' : cScore >= C_HI ? 'YSRCP' : cScore <= C_LO ? 'Alliance' : 'Neutral';
    return {ref: R, yrs, avgY, avgA, avgO, modelA, modelA0, bY, bA, modelB, modelC, cScore, wins, pY, avgWin, rec: yrs.filter((d) => d.win === 'YSRCP').length + '/' + yrs.length};
  }
  const Phi = (z) => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  const sumVotes = (rows, f) => { const s = [0, 0, 0, 0, 0, 0, 0, 0, 0]; rows.forEach((r) => f(r).forEach((x, i) => s[i] += +x || 0)); return s; };
  const LC = {YSRCP: '#1f5fa8', Alliance: '#d99400', Neutral: '#8a939c', Others: '#7b8794'};
  const tag = (lab, pre) => `<span class="tag ${lab === 'YSRCP' ? 'Y' : lab === 'Alliance' ? 'A' : lab === 'Others' ? 'O' : 'N'}">${pre && lab !== 'Neutral' ? pre + ' ' : ''}${esc(lab)}</span>`;
  const leanTag = (lab) => lab ? tag(lab === 'Neutral' ? 'Neutral' : lab, 'Biased to') : '<span class="note">–</span>';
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
  const lseq = (x, max) => `hsl(28 75% ${Math.round(97 - 37 * Math.min(1, x / max))}%)`;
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
    let ref = null;
    if (opts.useRef && opts.useRef(dn) && B.ref08) { const acc = [0, 0, 0, 0, 0, 0]; let w = 0; ix.forEach((i) => { const q = B.ref08[V[i][4]]; if (!q) return; const p = V[i][5] + 1; q.forEach((x, k) => acc[k] += p * x); w += p; }); if (w) ref = acc.map((x) => x / w); }
    return {n: ix.length, pop, sc, st, dev, dists, parts: grp.length, strictParts: comps.length, gapKm, encl, enclPop, span, scp, stp, votes, r: res(votes, undefined, ref), likely, d0,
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
    const a = `<li><span class="i">A</span><span>Model A: ${leanTag(r.modelA0)} <span class="note">(average YSRCP ${pct(r.avgY)}, Alliance ${pct(r.avgA)}; above 50% = biased)</span></span></li>` +
      (r.ref ? `<li><span class="i">•</span><span><span class="note">Against the same villages' old seats: YSRCP ${pct(r.avgY)} (${sgn(r.ref.dY)}), Alliance ${pct(r.avgA)} (${sgn(r.ref.dA)}); old seats led by ${r.ref.oldLead}.</span></span></li>` : '');
    return a +
      `<li><span class="i">B</span><span>Model B: ${leanTag(r.modelB)} <span class="note">(score YSRCP ${r.bY.toFixed(2)}, Alliance ${r.bA.toFixed(2)}; ${bcut()} or more = biased)</span></span></li>` +
      `<li><span class="i">C</span><span>Model C: ${leanTag(r.modelC)} <span class="note">(score ${cFmt(r.cScore)} = margins ${cFmt(r.cScore - r.yrs.filter((d) => d.win === 'YSRCP').length / r.yrs.length)} + win rate ${r.rec}; ${C_HI.toFixed(2)} or more = YSRCP, ${C_LO.toFixed(2)} or less = Alliance)</span></span></li>`;
  }
  // Model C colours: how many of 2014, 2019, 2024 YSRCP won
  const WCOL = {3: '#7fb3e8', 2: '#8fd18a', 1: '#f7df7c', 0: '#f19a90'}, WNAME = {3: 'safe', 2: 'winnable', 1: 'battleground', 0: 'difficult'};
  const winChip = (w) => w == null ? '<span class="note">–</span>' : `<span class="mchip" style="background:${WCOL[w]}">${w} of 3 · ${WNAME[w]}</span>`;
  const wLegend = () => [3, 2, 1, 0].map((w) => `<span><i style="background:${WCOL[w]}"></i>YSRCP won ${w} of 3 · ${WNAME[w]}</span>`).join('');
  function yearTable(r) {
    if (!r) return '<p class="note">No polling booth of its own.</p>';
    if (r.ref) { const c = (x) => `<span class="note">(${sgn(x)})</span>`;
      return `<table><thead><tr><th>Year</th><th class="n">YSRCP <span class="note">(change vs old seats)</span></th><th class="n">Alliance <span class="note">(change)</span></th><th class="n">Others</th><th>Winner</th></tr></thead><tbody>${r.yrs.map((d, k) => `<tr><td>${d.y}</td><td class="n">${pct(d.Y)} ${c(d.Y - r.ref.yrs[k].Y)}</td><td class="n">${pct(d.A)} ${c(d.A - r.ref.yrs[k].A)}</td><td class="n">${pct(d.O)}</td><td>${tag(d.win)}</td></tr>`).join('')}<tr><td><b>Average</b></td><td class="n"><b>${pct(r.avgY)}</b> ${c(r.ref.dY)}</td><td class="n"><b>${pct(r.avgA)}</b> ${c(r.ref.dA)}</td><td class="n"><b>${pct(r.avgO)}</b></td><td>${tag(r.avgWin)}</td></tr><tr><td class="note">Old seats (avg)</td><td class="n note">${pct(r.ref.rY)}</td><td class="n note">${pct(r.ref.rA)}</td><td></td><td>${tag(r.ref.oldLead)}</td></tr></tbody></table>`; }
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


  // ---------- seat-share test against the existing (2008) seats ----------
  // base.yrs[y] = [YSRCP seat share, Alliance seat share, YSRCP vote %, Alliance vote %] of the existing seats in the same area.
  // Fair range for a plan with n seats = existing seat share × n, rounded down to rounded up, widened by the allowed difference.
  const tol = () => +(localStorage.getItem('ap-tol') || 0);
  function seatTest(votesList, base, t) {
    t = t ?? tol(); const n = votesList.length, yrs = [];
    ['14', '19', '24'].forEach((y, k) => {
      let Y = 0, A = 0, vy = 0, va = 0, vt = 0;
      votesList.forEach((v) => { const a = +v[3 * k] || 0, b = +v[3 * k + 1] || 0, c = +v[3 * k + 2] || 0; if (a + b + c > 0) { if (a >= b) Y++; else A++; } vy += a; va += b; vt += a + b + c; });
      const [sY, sA, pY, pA] = base.yrs[y], eY = sY * n, eA = sA * n;
      const lo = (e) => Math.max(0, Math.floor(e + 1e-9) - t), hi = (e) => Math.min(n, Math.ceil(e - 1e-9) + t);
      const ex = (N, e) => N > hi(e) ? N - hi(e) : N < lo(e) ? N - lo(e) : 0;
      yrs.push({y: '20' + y, n, Y, A, eY, eA, rY: [lo(eY), hi(eY)], rA: [lo(eA), hi(eA)], xY: ex(Y, eY), xA: ex(A, eA), vY: vt ? 100 * vy / vt : 0, vA: vt ? 100 * va / vt : 0, bY: pY, bA: pA});
    });
    const fy = yrs.some((d) => d.xY > 0 || d.xA < 0), fa = yrs.some((d) => d.xA > 0 || d.xY < 0);
    return {yrs, verdict: fy && fa ? 'Mixed' : fy ? 'YSRCP' : fa ? 'Alliance' : 'Neutral'};
  }
  // the existing seats' row shows the official winners (base), not a recount of booth votes
  const officialRow = (T, base) => { if (!T || !base || !base.old_seats) return T; T.yrs.forEach((d) => { const b = base.yrs[d.y.slice(2)]; d.Y = Math.round(b[0] * base.old_seats); d.A = Math.round(b[1] * base.old_seats); }); return T; };
  const verdictTag = (v) => v === 'Neutral' ? tag('Neutral') : v === 'Mixed' ? '<span class="tag" style="background:#7d4fb3">Mixed</span>' : tag(v, 'Biased to');
  const baseFromRows = (rows, vi) => { const T = seatTest(rows.map((r) => r[vi]), {yrs: {14: [0, 0, 0, 0], 19: [0, 0, 0, 0], 24: [0, 0, 0, 0]}}, 0);
    const o = {}; T.yrs.forEach((d) => o[d.y.slice(2)] = [d.Y / d.n, d.A / d.n, d.vY, d.vA]); return {yrs: o}; };
  const rng = (r) => r[0] === r[1] ? r[0] : r[0] + '–' + r[1];
  // one cell: seats YSRCP / Alliance, marked when outside the fair range
  const seatCell = (d) => { const mk = (N, x, c) => x ? `<b style="color:${c}">${N}</b>` : N; return `${mk(d.Y, d.xY, x2c(d.xY, 'Y'))} / ${mk(d.A, d.xA, x2c(d.xA, 'A'))}`; };
  const x2c = (x, p) => (x > 0) === (p === 'Y') ? '#1f5fa8' : '#b87800';
  function testTable(T, label) {
    return `<table><thead><tr><th>Year</th><th class="n">Vote share YSRCP / Alliance</th><th class="n">Existing seats: YSRCP / Alliance</th><th class="n">Fair range for ${T.yrs[0].n} seats: YSRCP · Alliance</th><th class="n">${esc(label || 'This plan')}: YSRCP / Alliance</th><th>Year result</th></tr></thead><tbody>${T.yrs.map((d) => {
      const r = d.xY > 0 || d.xA < 0 ? 'YSRCP' : d.xA > 0 || d.xY < 0 ? 'Alliance' : 'Neutral';
      return `<tr><td>${d.y}</td><td class="n">${pct(d.vY)} / ${pct(d.vA)}</td><td class="n">${Math.round(100 * d.eY / d.n)}% / ${Math.round(100 * d.eA / d.n)}%</td><td class="n">${rng(d.rY)} · ${rng(d.rA)}</td><td class="n">${seatCell(d)}</td><td>${r === 'Neutral' ? tag('Neutral') : tag(r, 'More seats to')}${d.xY ? ` <span class="note">(YSRCP ${sgn(d.xY, 0)})</span>` : ''}${d.xA ? ` <span class="note">(Alliance ${sgn(d.xA, 0)})</span>` : ''}</td></tr>`; }).join('')}</tbody></table>`;
  }
  const TESTNOTE = 'Neutral = in every year the plan gives each side about the same share of seats as the existing (2008) seats gave it in the same area (same voters, so the same vote share). Fair range = existing seat share × number of seats, rounded down to rounded up. Biased to a party = it gets more seats than that range in at least one year, and never fewer. Alliance = TDP + JSP + BJP in all three years.';
  const tolSeg = () => `<div class="fld"><span>Allowed difference</span><div class="seg" id="ap-tol"><button data-v="0" aria-pressed="${tol() === 0}">Exact range</button><button data-v="1" aria-pressed="${tol() === 1}">±1 seat</button></div></div>`;
  const tolHook = (redraw) => { const el = document.getElementById('ap-tol'); if (el) el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; localStorage.setItem('ap-tol', b.dataset.v); redraw(); }; };
  const winTags = (x) => x ? x.yrs.map((d) => `<span title="${d.y}" class="tag ${d.win === 'YSRCP' ? 'Y' : d.win === 'Alliance' ? 'A' : 'O'}" style="padding:1px 5px">${d.y.slice(2)}</span>`).join(' ') : '';
  // plan verdict: seats YSRCP leads on the 3-election average, against the range of Ranks 1-6
  const favours = (w, lo, hi) => w > hi ? 'YSRCP' : w < lo ? 'Alliance' : 'Neutral';
  const favTag = (l) => l === 'Neutral' ? tag('Neutral') : tag(l, 'Favours');
  const PACK = 'Model A and B mark single seats where one side is very strong. A map drawn to help one party packs the other party\'s voters into a few very strong seats, so a plan that helps YSRCP can have <i>more</i> seats biased to the Alliance, and the other way round. Who a plan favours is therefore judged by seats won on the 3-election average, against the range of Ranks 1–6.';

  // ---------- margins: YSRCP lead over the strongest rival, per year ----------
  const MCUT = 5;
  const MCAT = [['S', 'YSRCP strong', '#8fd18a'], ['E', 'YSRCP edge', '#9cc6f0'], ['W', 'YSRCP weak', '#f7df7c'], ['V', 'YSRCP very weak', '#f19a90']];
  const MCOL = {S: '#8fd18a', E: '#9cc6f0', W: '#f7df7c', V: '#f19a90'};
  const mcat = (l) => l >= MCUT ? 'S' : l >= 0 ? 'E' : l > -MCUT ? 'W' : 'V';
  // from a res() object: one entry per year 2014/2019/2024 (null when no votes that year)
  const marg = (x) => YRS.map((y) => { const d = x && x.yrs.find((q) => q.y === y); if (!d) return null; const l = d.Y - d.A; return {y, l, c: mcat(l)}; });
  const mColor = (c) => MCOL[c] || '#e3e6ea';
  const mCell = (m) => m ? `<td class="n mc" style="background:${MCOL[m.c]}">${sgn(m.l)}</td>` : '<td class="n note">–</td>';
  const mCells = (x) => marg(x).map(mCell).join('');
  const mChips = (x) => marg(x).map((m, k) => m ? `<span class="mchip" style="background:${MCOL[m.c]}">${YRS[k]}: <b>${sgn(m.l)}</b></span>` : `<span class="mchip">${YRS[k]}: –</span>`).join(' ');
  const mLegend = () => MCAT.map(([k, t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('') + `<span class="note">Lead = YSRCP vote share minus the Alliance's, in points. Strong: +${MCUT} or more · edge: 0 to +${MCUT} · weak: 0 to −${MCUT} · very weak: below −${MCUT}.</span>`;
  // counts of seats in each margin class, per year
  const mCount = (resList) => YRS.map((y, k) => { const c = {S: 0, E: 0, W: 0, V: 0}; resList.forEach((x) => { const m = marg(x)[k]; if (m) c[m.c]++; }); return c; });
  const mCountCell = (c) => `<td class="n mcount">${['S', 'E', 'W', 'V'].map((k) => `<span style="background:${MCOL[k]}">${c[k]}</span>`).join('')}</td>`;
  // ---------- plan-level Model A / Model B test against the existing seats of the same area ----------
  // each seat is labelled by Model A (average share above 50%) or Model B (winning-share score of bcut or more);
  // the plan is neutral when it has about as many seats biased to each side as the existing seats had (share × seats)
  function modelTest(list, baseList, which, t) {
    t = t ?? tol();
    const lab = (v) => { const r = res(v); return r ? (which === 'A' ? r.modelA0 : which === 'C' ? r.modelC : r.modelB) : null; };
    const cnt = (L) => { const c = {YSRCP: 0, Alliance: 0, Neutral: 0}; L.forEach((v) => { const l = lab(v); if (l) c[l]++; }); return c; };
    const c = cnt(list), b = cnt(baseList), n = list.length, bn = baseList.length || 1;
    const out = {c, b, n, bn, rng: {}, x: {}};
    ['YSRCP', 'Alliance'].forEach((k) => { const e = b[k] / bn * n, lo = Math.max(0, Math.floor(e + 1e-9) - t), hi = Math.min(n, Math.ceil(e - 1e-9) + t);
      out.rng[k] = [lo, hi]; out.x[k] = c[k] > hi ? c[k] - hi : c[k] < lo ? c[k] - lo : 0; });
    const fy = out.x.YSRCP > 0 || out.x.Alliance < 0, fa = out.x.Alliance > 0 || out.x.YSRCP < 0;
    out.verdict = fy && fa ? 'Mixed' : fy ? 'YSRCP' : fa ? 'Alliance' : 'Neutral';
    return out;
  }
  const mtCell = (T, k) => { const N = T.c[k], x = T.x[k]; return x ? `<b style="color:${x2c(x, k === 'YSRCP' ? 'Y' : 'A')}">${N}</b>` : N; };
  const MODELNOTE = () => `Model A: a seat is biased to a side when that side's average vote over 2014, 2019 and 2024 is above 50%. Model B: a seat is biased to a side when the vote shares of the years it won add up to ${bcut()} or more (for example, two wins at 75% each). Model C: score = YSRCP's margins over 2014, 2019 and 2024 added up (as fractions) + YSRCP's win rate; 0.70 or more leans YSRCP, 0.40 or less leans Alliance, in between is neutral. The plan is neutral when it has about as many biased seats of each side as the existing seats of the same area had (their share × number of seats, rounded down to rounded up). Coloured numbers are outside that range.`;
  function modelTable(rowsBy, plans, baseVotes, which, labelOf) {
    return `<table><thead><tr><th>Plan</th><th class="n">Seats</th><th class="n">Biased to YSRCP <span class="note">(fair)</span></th><th class="n">Biased to Alliance <span class="note">(fair)</span></th><th class="n">Neutral</th><th>Verdict</th></tr></thead><tbody>${plans.map((p) => {
      const T = modelTest(rowsBy(p.key), baseVotes, which), ex = p.key === 'P0';
      return `<tr data-p="${p.key}"><td><b>${esc(labelOf ? labelOf(p) : p.label)}</b></td><td class="n">${T.n}</td><td class="n">${ex ? T.c.YSRCP : mtCell(T, 'YSRCP')} <span class="note">(${rng(T.rng.YSRCP)})</span></td><td class="n">${ex ? T.c.Alliance : mtCell(T, 'Alliance')} <span class="note">(${rng(T.rng.Alliance)})</span></td><td class="n">${T.c.Neutral}</td><td>${ex ? '<span class="note">the benchmark</span>' : verdictTag(T.verdict)}</td></tr>`; }).join('')}</tbody></table>`;
  }
  // one row of a plan's seat results for a single test: 'Y' year test, 'A' / 'B' model tests
  function testVerdict(which, list, base, baseList) { return which === 'Y' ? seatTest(list, base).verdict : modelTest(list, baseList, which).verdict; }

  // ---------- caste support estimate for any set of villages (values set on the Caste support page) ----------
  const SUPKEY = 'ap-caste-support-v1', SUPDEF = [40, 50, 5];
  const supSet = () => { try { const s = JSON.parse(localStorage.getItem(SUPKEY) || 'null'); if (s && s.state) return s; } catch (e) {} return {state: {}, dist: {}, ac: {}}; };
  const supSetCount = (S) => Object.keys(S.state).length + Object.values(S.dist).reduce((n, o) => n + Object.keys(o).length, 0) + Object.values(S.ac).reduce((n, o) => n + Object.keys(o).length, 0);
  function supportEst(ix, B, VC, M, SET) {
    SET = SET || supSet(); const NG = M.castes.length; let P = 0, YL = 0, YH = 0, O = 0;
    ix.forEach((i) => { const v = B.v[i], row = VC.rows[VC.v[i]], d = B.D[v[1]], a = v[4];
      for (let g = 0; g < NG; g++) { const x = v[5] * row[g] / 1000; if (!x) continue; const e = (SET.ac[a] && SET.ac[a][g]) || (SET.dist[d] && SET.dist[d][g]) || SET.state[g] || SUPDEF;
        YL += x * e[0] / 100; YH += x * e[1] / 100; O += x * e[2] / 100; P += x; } });
    if (!P) return null; const yl = 100 * YL / P, yh = 100 * YH / P, o = 100 * O / P, y = (yl + yh) / 2;
    const L = (yy) => yy - (100 - yy - o), lo = L(yl), mid = L(y), hi = L(yh);
    return {yl, yh, o, al: 100 - yl - o, ah: 100 - yh - o, lead: mid, lo, hi, c: mcat(mid), cl: mcat(lo), ch: mcat(hi)};
  }
  const CNAME = {S: 'strong', E: 'edge', W: 'weak', V: 'very weak'};
  const supChips = (x) => x ? ['cl', 'c', 'ch'].map((k, j) => `<span class="mchip" style="background:${MCOL[x[k]]}" title="${['low end', 'middle', 'high end'][j]}">${CNAME[x[k]]}</span>`).join(' ') : '';
  const resAC = (r) => res(r[9], undefined, r[14]);
  return {C_HI, C_LO, cFmt, YRS, WCOL, WNAME, winChip, wLegend, lseq, supSet, supSetCount, supportEst, supChips, CNAME, MCUT, MCAT, MCOL, mcat, marg, mColor, mCell, mCells, mChips, mLegend, mCount, mCountCell, modelTest, modelTable, MODELNOTE, testVerdict, rng, seatCell, MODE, officialRow, seatTest, verdictTag, baseFromRows, testTable, TESTNOTE, tolSeg, tolHook, winTags, tol, resAC, favours, favTag, PACK, CFG, $, esc, fmt, pct, sgn, avg, get, login, logout, guard, locked, nav, res, bcut, sumVotes, LC, tag, leanTag, safety, wasted, Phi,
    projFor, pathOf, linesOf, centroid, walk, PAL, tip, seq, checkSeat, mandTotals, checkList, modelLines, yearTable, casteBars, sortable, csv, download};
})();
