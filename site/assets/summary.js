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

function draw(M, ACS, PCS) {
  if (!M.base || !M.base.__state__) { app.innerHTML = '<p class="r">The data files on this site are older than the page code. Upload the data folder from the same update.</p>'; return; }
  const P = M.plans;
  const AC = {}, PC = {}, pcBase = AP.baseFromRows(PCS.P0, 8);
  P.forEach((p) => { AC[p.key] = AP.seatTest(ACS[p.key].map((r) => r[9]), M.base.__state__); if (p.key === 'P0') AP.officialRow(AC.P0, M.base.__state__); PC[p.key] = AP.seatTest(PCS[p.key].map((r) => r[8]), pcBase); });
  // state caste mix from Rank 1 ACs
  const cm = {}; let tp = 0; ACS.R1.forEach((r) => { tp += r[4]; (r[11] || []).forEach(([g, s]) => cm[g] = (cm[g] || 0) + s * r[4]); });
  const ctop = Object.entries(cm).map(([g, s]) => [+g, s / tp]).sort((a, b) => b[1] - a[1]);
  const cat = {}; ACS.R1.forEach((r) => Object.entries(r[12]).forEach(([k, s]) => cat[k] = (cat[k] || 0) + s * r[4] / tp));
  const fbd = (k) => [...new Set(M.fallback.filter((f) => f[0] === k).map((f) => f[1]))];
  const r2 = fbd('R2'), b2 = [...new Set([...fbd('BY2'), ...fbd('BA2')])];
  const fb = `<p class="note">${r2.length ? `Rank 2–6 do not exist for ${r2.join(' and ')} (only one valid plan): Rank 1 is used there. ` : ''}${b2.length ? `No second, different biased map was found for ${b2.join(', ')}: map 2 repeats map 1 there.` : ''}</p>`;
  const cell = (d) => { const c = (N, x, q) => x ? `<b style="color:${(x > 0) === (q === 'Y') ? '#1f5fa8' : '#b87800'}">${N}</b>` : N; return `${c(d.Y, d.xY, 'Y')} / ${c(d.A, d.xA, 'A')}`; };
  const table = (S, lab) => { const y0 = S.R1.yrs;
    return `<div class="tbl"><table><thead><tr><th>Plan</th>${y0.map((d) => `<th class="n">${d.y} YSRCP / Alliance<br><span class="note">fair: ${d.rY[0] === d.rY[1] ? d.rY[0] : d.rY[0] + '–' + d.rY[1]} / ${d.rA[0] === d.rA[1] ? d.rA[0] : d.rA[0] + '–' + d.rA[1]}</span></th>`).join('')}<th>Verdict</th></tr></thead><tbody>${P.map((p) => { const t = S[p.key], ex = p.key === 'P0';
      return `<tr><td><b>${esc(ex ? lab : p.label)}</b></td>${t.yrs.map((d) => `<td class="n">${ex ? d.Y + ' / ' + d.A : cell(d)}</td>`).join('')}<td>${ex ? '<span class="note">the benchmark</span>' : AP.verdictTag(t.verdict)}</td></tr>`; }).join('')}</tbody></table></div>`; };
  const head = '', row = () => '';
  const r1 = {wY: ACS.R1.filter((r) => { const x = AP.res(r[9]); return x && x.avgWin === 'YSRCP'; }).length};
  // district grid: one test at a time (year test, Model A, Model B)
  const P0d = (d) => ACS.P0.filter((r) => r[3] === d).map((r) => r[9]);
  const DCOLS = [['R1', 'Rank 1'], ['BY', 'YSRCP-biased 1'], ['BY2', 'YSRCP-biased 2'], ['BA', 'Alliance-biased 1'], ['BA2', 'Alliance-biased 2']];
  let TEST = (() => { try { return localStorage.getItem('ap-test') || 'Y'; } catch (e) { return 'Y'; } })();
  const dRowsOf = () => M.districts.map((d) => {
    const v = (p) => AP.verdictTag(AP.testVerdict(TEST, ACS[p].filter((r) => r[3] === d.name).map((r) => r[9]), M.base[d.name], P0d(d.name)));
    return `<tr class="click" data-d="${esc(d.name)}"><td><b>${esc(d.name)}</b></td><td class="n">${d.seats}${d.sc || d.st ? ` <span class="note">(${[d.sc ? d.sc + ' SC' : '', d.st ? d.st + ' ST' : ''].filter(Boolean).join(', ')})</span>` : ''}</td>${DCOLS.map(([k]) => `<td>${v(k)}</td>`).join('')}</tr>`; }).join('');
  // margin table: per district, seats in each margin class, per year, for one plan
  let MPLAN = (() => { try { return localStorage.getItem('ap-mplan') || 'R1'; } catch (e) { return 'R1'; } })();
  if (!P.some((p) => p.key === MPLAN)) MPLAN = 'R1';
  const mRowsOf = () => { const all = [];
    const rows = M.districts.map((d) => { const L = ACS[MPLAN].filter((r) => r[3] === d.name).map((r) => AP.res(r[9])); all.push(...L); const C = AP.mCount(L), y = (k) => C[k].S + C[k].E;
      return `<tr class="click" data-d="${esc(d.name)}"><td><b>${esc(d.name)}</b></td><td class="n">${L.length}</td>${C.map(AP.mCountCell).join('')}<td class="n"><b>${y(0)}</b> / <b>${y(1)}</b> / <b>${y(2)}</b></td></tr>`; }).join('');
    const C = AP.mCount(all), y = (k) => C[k].S + C[k].E;
    return rows + `<tr class="tot"><td><b>Whole state</b></td><td class="n"><b>${all.length}</b></td>${C.map(AP.mCountCell).join('')}<td class="n"><b>${y(0)} / ${y(1)} / ${y(2)}</b></td></tr>`; };
  const P0all = ACS.P0.map((r) => r[9]);
  app.innerHTML = `
  <div class="page-h"><h1>Andhra Pradesh delimitation 2026: summary</h1>
  <p>266 Assembly seats (ACs) and 38 Lok Sabha seats (PCs) on the 2011 Census: every AC within ±10% of ${fmt(M.avg)} people, inside one of the 28 districts, in one connected piece. Results are 2014, 2019 and 2024 votes added up village by village. <b>Alliance</b> = TDP + JSP + BJP in all three years.</p></div>
  <div class="tiles">
    <div class="tile"><b>266</b><small>new ACs (now 175) · 45 SC, 15 ST</small></div>
    <div class="tile"><b>38</b><small>new PCs (now 25) · ${M.nsc} SC, ${M.nst} ST (state SC ${M.sc_pct}%, ST ${M.st_pct}%)</small></div>
    <div class="tile"><b>${fmt(M.avg)}</b><small>people per AC (±10%)</small></div>
    <div class="tile"><b>${fmt(M.pcavg)}</b><small>people per PC = 7 ACs</small></div>
    <div class="tile"><b>${AP.verdictTag(AC.R1.verdict)}</b><small>Rank 1 against the existing seats' seat share (2014, 2019, 2024)</small></div>
  </div>
  <div class="cards">
    <a href="plans.html"><b>AC plans →</b><span>Rank 1–6 and the two biased combinations, district by district: map, results by mandal and AC, rule check, and whether each plan is neutral or biased.</span></a>
    <a href="pcs.html"><b>Parliament (PC) →</b><span>38 PCs of 7 ACs for each AC plan, with SC/ST reservation, results and bias.</span></a>
    <a href="caste.html"><b>Caste →</b><span>Caste make-up of every new AC, PC and mandal, on a map you can colour by any caste.</span></a>
    <a href="builder.html"><b>AC builder & checker →</b><span>Draw your own AC from whole mandals or villages and check it against every rule, and see the district's seat share against the existing seats.</span></a>
  </div>
  <section class="sec"><h2>Is each plan neutral or biased? (Assembly, whole state)</h2>
  <p class="note">${AP.TESTNOTE} Whole state: the benchmark is all 175 existing seats; coloured numbers are outside the fair range. The allowed difference can be changed on the AC plans page.</p>
  ${table(AC, 'Existing 2008 (175 ACs)')}${fb}</section>
  <section class="sec"><h2>Is each plan neutral or biased? (Parliament)</h2>
  ${table(PC, 'Existing 2008 (25 PCs)')}<p class="note">Benchmark: today's 25 PCs on the same Assembly votes.</p></section>
  <section class="sec"><h2>Model A and Model B (Assembly, whole state)</h2>
  <p class="note">${AP.MODELNOTE()} Benchmark: all 175 existing seats.</p>
  <div><h3>Model A</h3><div class="tbl" style="max-height:none">${AP.modelTable((k) => ACS[k].map((r) => r[9]), P, P0all, 'A', (p) => p.key === 'P0' ? 'Existing 2008 (175 ACs)' : p.label)}</div></div>
  <div style="margin-top:14px"><h3>Model B</h3><div class="tbl" style="max-height:none">${AP.modelTable((k) => ACS[k].map((r) => r[9]), P, P0all, 'B', (p) => p.key === 'P0' ? 'Existing 2008 (175 ACs)' : p.label)}</div></div></div></section>
  <section class="sec"><h2>District by district</h2>
  <div class="bar" style="border:0;padding:4px 0"><div class="fld"><span>Test</span><div class="seg" id="dtest"><button data-v="Y">2014 / 2019 / 2024 seat test</button><button data-v="A">Model A</button><button data-v="B">Model B</button></div></div></div>
  <p class="note" id="dnote"></p>
  <div class="tbl" style="max-height:none"><table><thead><tr><th>District</th><th class="n">Seats</th>${DCOLS.map(([, t]) => `<th>${t}</th>`).join('')}</tr></thead><tbody id="dt"></tbody></table></div></section>
  <section class="sec"><h2>Margins district by district</h2>
  <div class="bar" style="border:0;padding:4px 0"><label class="fld"><span>Plan</span><select id="mplan">${P.map((p) => `<option value="${p.key}">${esc(p.label)}</option>`).join('')}</select></label></div>
  <p class="note">Seats in each district where YSRCP is strong / edge / weak / very weak, in 2014, 2019 and 2024. Click a district to open it.</p>
  <div class="legend">${AP.mLegend()}</div>
  <div class="tbl" style="max-height:none"><table><thead><tr><th>District</th><th class="n">Seats</th><th class="n">2014<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">2019<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">2024<br><span class="note">strong · edge · weak · very weak</span></th><th class="n">YSRCP wins<br><span class="note">14 / 19 / 24</span></th></tr></thead><tbody id="mt"></tbody></table></div></section>
  <section class="sec grid2"><div class="card"><h2>Caste make-up of the state</h2>${AP.casteBars(ctop.slice(0, 12), cat, M, 12)}<p class="note">From the mandal-wise caste survey file, spread over villages by population.</p></div>
  <div class="card"><h2>How the plans were made</h2><ul class="chk">
  <li><span class="i">1</span><span>Rank 1–6: the six best ways to draw each district's ACs, fewest split mandals first, then compactness and keeping 2008 seats together.</span></li>
  <li><span class="i">2</span><span>YSRCP-biased / Alliance-biased: the same rules (±10%, one district, connected, SC/ST seats by population; any mandal may be split), drawn to give one side the most seats over 2014, 2019 and 2024.</span></li>
  <li><span class="i">3</span><span>PCs: 7 neighbouring ACs each; may cross districts but splits are kept low; ±10% of ${fmt(M.pcavg)}; SC/ST PCs are those with the highest SC/ST share.</span></li>
  <li><span class="i">4</span><span>Villages without a polling booth of their own vote at a nearby booth: they carry a share of that booth's votes in seat totals but show no result of their own.</span></li></ul></div></section>
  <footer>Census 2011 population · Election results 2014, 2019, 2024 (booth level) · caste survey file "MANDAL WISE CASTE REVISED-F".</footer>`;
  const go = (e) => { const tr = e.target.closest('tr[data-d]'); if (tr) location.href = 'plans.html#d=' + encodeURIComponent(tr.dataset.d); };
  const drawD = () => { [...$('dtest').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === TEST)); $('dt').innerHTML = dRowsOf();
    $('dnote').innerHTML = TEST === 'Y' ? 'Seat-share test in each district, year by year (benchmark: the existing seats of that district). Click a district to open it.' : AP.MODELNOTE() + ' Benchmark: the existing seats of each district. Click a district to open it.'; };
  const drawM = () => { $('mplan').value = MPLAN; $('mt').innerHTML = mRowsOf(); };
  $('dtest').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; TEST = b.dataset.v; try { localStorage.setItem('ap-test', TEST); } catch (er) {} drawD(); };
  $('mplan').onchange = () => { MPLAN = $('mplan').value; try { localStorage.setItem('ap-mplan', MPLAN); } catch (er) {} drawM(); };
  $('dt').onclick = go; $('mt').onclick = go; drawD(); drawM();
}
})();
