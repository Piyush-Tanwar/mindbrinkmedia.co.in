(() => {
const {$, esc, fmt, pct, sgn} = AP;
const app = $('app');
if (AP.locked()) {
  app.innerHTML = `<form class="login" id="lf"><h1>AP Delimitation 2026</h1><p class="note">Private analysis. Sign in to continue.</p>
  <label for="lu">User name</label><input id="lu" type="text" autocomplete="username" required>
  <label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" required>
  <button class="btn main" type="submit">Sign in</button><div id="lerr" role="alert"></div></form>`;
  $('lf').onsubmit = async (e) => {
    e.preventDefault(); $('lerr').textContent = 'Checking…';
    try { if (await AP.login($('lu').value, $('lp').value)) location.reload(); else $('lerr').textContent = 'Wrong user name or password.'; }
    catch (err) { $('lerr').textContent = 'Could not sign in: ' + err.message; }
  };
  return;
}
AP.nav('index.html');
app.innerHTML = '<p class="loading">Loading…</p>';
Promise.all([AP.get('data/meta.json'), AP.get('data/acs.json'), AP.get('data/pcs.json')]).then(([M, ACS, PCS]) => draw(M, ACS, PCS)).catch((e) => app.innerHTML = `<p class="r">Could not open the data: ${esc(e.message)}</p>`);

function counts(rows, vi) {
  const c = {aY: 0, aA: 0, aN: 0, bY: 0, bA: 0, bN: 0, wY: 0, wA: 0, n: rows.length};
  const vs = [];
  rows.forEach((r) => { const x = AP.res(r[vi]); if (!x) return; vs.push(r[vi]);
    c['a' + x.modelA[0]]++; c['b' + x.modelB[0]]++; x.avgWin === 'YSRCP' ? c.wY++ : c.wA++; });
  c.gap = AP.wasted(vs); return c;
}
function draw(M, ACS, PCS) {
  const P = M.plans, ranks = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
  const AC = {}, PC = {};
  P.forEach((p) => { AC[p.key] = counts(ACS[p.key], 9); PC[p.key] = counts(PCS[p.key], 8); });
  const med = (f) => { const a = ranks.map(f).sort((x, y) => x - y); return (a[2] + a[3]) / 2; };
  const fav = (S, p) => { const w = ranks.map((k) => S[k].wY); return AP.favours(S[p].wY, Math.min(...w), Math.max(...w)); };
  const r1 = AC.R1, r1p = PC.R1;
  // state caste mix from Rank 1 ACs
  const cm = {}; let tp = 0; ACS.R1.forEach((r) => { tp += r[4]; (r[11] || []).forEach(([g, s]) => cm[g] = (cm[g] || 0) + s * r[4]); });
  const ctop = Object.entries(cm).map(([g, s]) => [+g, s / tp]).sort((a, b) => b[1] - a[1]);
  const cat = {}; ACS.R1.forEach((r) => Object.entries(r[12]).forEach(([k, s]) => cat[k] = (cat[k] || 0) + s * r[4] / tp));
  const fb = M.fallback.length ? `<p class="note">Rank 2–6 do not exist for ${[...new Set(M.fallback.map((f) => f[1]))].join(' and ')} (only one valid plan); Rank 1 is used there.</p>` : '';
  const row = (S, p) => { const s = S[p.key]; const ps = p.key !== 'P0';
    return `<tr><td><b>${esc(p.label)}</b></td><td class="n Yc">${s.wY}</td><td class="n Ac">${s.wA}</td><td class="n">${s.aY} / ${s.aA} / ${s.aN}</td><td class="n">${s.bY} / ${s.bA} / ${s.bN}</td><td>${ps ? AP.favTag(fav(S, p.key)) : '–'}</td></tr>`; };
  const head = `<thead><tr><th>Plan</th><th class="n">YSRCP leads</th><th class="n">Alliance leads</th><th class="n">Model A: YSRCP / Alliance / Neutral</th><th class="n">Model B: YSRCP / Alliance / Neutral</th><th>Plan favours</th></tr></thead>`;
  // district grid
  const dRows = M.districts.map((d) => {
    const yw = (p) => ACS[p].filter((r) => r[3] === d.name).filter((r) => { const x = AP.res(r[9]); return x && x.avgWin === 'YSRCP'; }).length;
    const rs = ranks.map(yw), lo = Math.min(...rs), hi = Math.max(...rs);
    return `<tr class="click" data-d="${esc(d.name)}"><td><b>${esc(d.name)}</b></td><td class="n">${d.seats}${d.sc || d.st ? ` <span class="note">(${[d.sc ? d.sc + ' SC' : '', d.st ? d.st + ' ST' : ''].filter(Boolean).join(', ')})</span>` : ''}</td><td class="n">${lo === hi ? lo : lo + '–' + hi}</td><td class="n Yc">${yw('BY')}</td><td class="n Ac">${yw('BA')}</td></tr>`; }).join('');
  app.innerHTML = `
  <div class="page-h"><h1>Andhra Pradesh delimitation 2026: summary</h1>
  <p>266 Assembly seats (ACs) and 38 Lok Sabha seats (PCs) on the 2011 Census: every AC within ±10% of ${fmt(M.avg)} people, inside one of the 28 districts, in one connected piece. Results are 2014, 2019 and 2024 votes added up village by village. <b>Alliance</b> = TDP + JSP + BJP in all three years.</p></div>
  <div class="tiles">
    <div class="tile"><b>266</b><small>new ACs (now 175) · 45 SC, 15 ST</small></div>
    <div class="tile"><b>38</b><small>new PCs (now 25) · ${M.nsc} SC, ${M.nst} ST (state SC ${M.sc_pct}%, ST ${M.st_pct}%)</small></div>
    <div class="tile"><b>${fmt(M.avg)}</b><small>people per AC (±10%)</small></div>
    <div class="tile"><b>${fmt(M.pcavg)}</b><small>people per PC = 7 ACs</small></div>
    <div class="tile"><b><span style="color:var(--y)">${r1.aY}</span> / <span style="color:#a06d00">${r1.aA}</span> / ${r1.aN}</b><small>Rank 1 ACs, Model A: YSRCP / Alliance / Neutral</small></div>
    <div class="tile"><b><span style="color:var(--y)">${AC.BA.wY}–${AC.BY.wY}</span></b><small>YSRCP seats on 3-election average: Alliance-biased to YSRCP-biased map (Rank 1: ${r1.wY})</small></div>
  </div>
  <div class="cards">
    <a href="plans.html"><b>AC plans →</b><span>Rank 1–6 and the two biased combinations, district by district: map, results by mandal and AC, rule check and bias of every AC.</span></a>
    <a href="pcs.html"><b>Parliament (PC) →</b><span>38 PCs of 7 ACs for each AC plan, with SC/ST reservation, results and bias.</span></a>
    <a href="caste.html"><b>Caste →</b><span>Caste make-up of every new AC, PC and mandal, on a map you can colour by any caste.</span></a>
    <a href="builder.html"><b>AC builder & checker →</b><span>Draw your own AC from whole mandals or villages and check it against every rule and both bias models.</span></a>
  </div>
  <section class="sec"><h2>Is each plan neutral or biased? (Assembly)</h2>
  <p class="note">Model A: a seat is biased to a party when its 3-election average share is above 50%. Model B: score = Σ (won that year × share) over 2014, 2019, 2024; biased at ${AP.bcut()} or more (max 3). "Leads" = which side is ahead on the average of the three elections.</p><p class="note"><b>Why the biased maps look "the wrong way round" in Model A/B.</b> ${AP.PACK}</p>
  <div class="tbl"><table>${head}<tbody>${P.map((p) => row(AC, p)).join('')}</tbody></table></div>${fb}</section>
  <section class="sec"><h2>Is each plan neutral or biased? (Parliament)</h2>
  <div class="tbl"><table>${head}<tbody>${P.map((p) => row(PC, p.key === 'P0' ? {...p, label: 'Existing 2008 (25 PCs)'} : p)).join('')}</tbody></table></div>
  <p class="note">"Existing 2008" = today's 25 PCs.</p></section>
  <section class="sec"><h2>District by district</h2>
  <p class="note">Seats YSRCP leads on the average of 2014, 2019 and 2024 under each kind of map. Click a district to open it.</p>
  <div class="tbl"><table><thead><tr><th>District</th><th class="n">Seats</th><th class="n">YSRCP leads: Ranks 1–6</th><th class="n">YSRCP-biased map</th><th class="n">Alliance-biased map</th></tr></thead><tbody id="dt">${dRows}</tbody></table></div></section>
  <section class="sec grid2"><div class="card"><h2>Caste make-up of the state</h2>${AP.casteBars(ctop.slice(0, 12), cat, M, 12)}<p class="note">From the mandal-wise caste survey file, spread over villages by population.</p></div>
  <div class="card"><h2>How the plans were made</h2><ul class="chk">
  <li><span class="i">1</span><span>Rank 1–6: the six best ways to draw each district's ACs, fewest split mandals first, then compactness and keeping 2008 seats together.</span></li>
  <li><span class="i">2</span><span>YSRCP-biased / Alliance-biased: the same rules (±10%, one district, connected, at most 2 more split mandals), drawn to give the most seats to one side on the 3-election average.</span></li>
  <li><span class="i">3</span><span>PCs: 7 neighbouring ACs each; may cross districts but splits are kept low; ±10% of ${fmt(M.pcavg)}; SC/ST PCs are those with the highest SC/ST share.</span></li>
  <li><span class="i">4</span><span>Villages without a polling booth of their own vote at a nearby booth: they carry a share of that booth's votes in seat totals but show no result of their own.</span></li></ul></div></section>
  <footer>Census 2011 population · Election results 2014, 2019, 2024 (booth level) · caste survey file "MANDAL WISE CASTE REVISED-F".</footer>`;
  $('dt').onclick = (e) => { const tr = e.target.closest('tr[data-d]'); if (tr) location.href = 'plans.html#d=' + encodeURIComponent(tr.dataset.d); };
}
})();
