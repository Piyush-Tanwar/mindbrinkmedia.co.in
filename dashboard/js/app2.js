(() => {
const X = window.APX, S = X.S;
dash.draw('avg', (e) => { const r = dash.data('state_tot'); e.textContent = r.status === 'ok' && r.data && r.data[0] ? X.inr(r.data[0].avg) : '—'; if (r.status !== 'loading') e.classList.remove('dash-skeleton'); });
dash.draw('crumbs', (nav) => {
  nav.replaceChildren();
  const items = [['state', 'Andhra Pradesh']];
  if (S.level !== 'state' && S.district) items.push(['district', S.district + ' district']);
  if (S.ac != null && ['ac', 'mandal', 'village'].includes(S.level)) { const a = X.acRow(S.ac); items.push(['ac', 'AC ' + S.ac + (a ? ' ' + a.ac_name : '')]); }
  if (S.mandal && ['mandal', 'village'].includes(S.level)) items.push(['mandal', S.mandal + ' mandal']);
  if (S.vid && S.level === 'village') { const v = (X.vrows() || []).find((r) => r.vid === S.vid); items.push(['village', v ? v.village : 'Village']); }
  items.forEach(([lv, label], i) => {
    if (i) nav.append(X.el('span', 'ap-sep', '›'));
    const b = X.el('button', 'ap-crumb' + (lv === S.level ? ' is-on' : ''), label);
    b.addEventListener('click', () => {
      if (lv === 'state') X.go({level: 'state', ac: null, mandal: null, vid: null});
      else if (lv === 'district') X.openDistrict(S.district);
      else if (lv === 'ac') X.go({level: 'ac', mandal: null, vid: null});
      else if (lv === 'mandal') X.go({level: 'mandal', vid: null});
    });
    nav.append(b);
  });
});
dash.draw('maptitle', (h) => {
  const p = X.planRow(); const plab = p ? p.label : ''; const d = X.distRow();
  const t = {state: 'Andhra Pradesh — 28 districts and their seats',
    district: S.district + ' — ' + (S.plan === 'P0' ? 'existing 2008 ACs' : (d ? d.seats : '') + ' proposed ACs, ' + plab),
    ac: 'AC ' + S.ac + ' — its mandals and villages (' + plab + ')',
    mandal: S.mandal + ' mandal — villages coloured by AC (' + plab + ')',
    village: S.mandal + ' mandal — selected village (' + plab + ')'}[S.level];
  h.textContent = t || '—';
});
dash.draw('legend', (e) => {
  e.replaceChildren();
  const add = (sw, txt) => { const s = X.el('span'); const k = X.el('span', 'ap-sw'); Object.assign(k.style, sw); s.append(k, document.createTextNode(txt)); e.append(s); };
  if (S.level === 'state') { add({background: X.color(1), opacity: .7}, 'Plans ready (number = seats)'); add({background: 'var(--cds-chart-muted)', opacity: .35}, 'Not drawn'); }
  else if (S.level === 'district') { add({border: '2px solid var(--color-fg)'}, 'AC boundary'); add({border: '1px solid var(--color-fg-muted)'}, 'Mandal boundary'); add({border: '2px solid var(--color-warn)'}, 'SC reserved'); add({border: '2px solid var(--color-ok)'}, 'ST reserved'); }
  else if (S.level === 'ac') { add({border: '2px solid var(--color-fg)'}, 'This AC'); add({background: 'var(--cds-chart-muted)', opacity: .3}, 'Other ACs'); add({border: '1px solid var(--color-fg-muted)'}, 'Mandal boundary'); }
  else { add({border: '2px solid var(--color-fg)'}, 'AC boundary'); add({border: '2px dashed var(--color-warn)'}, 'Village moved by the split rule'); }
});
dash.draw('map', {
  mount(el) {
    const svg = d3.select(el).append('svg').attr('role', 'img');
    const tip = d3.select(el).append('div').attr('class', 'ap-tip').style('display', 'none');
    return {svg, tip};
  },
  update(el, {svg, tip}) {
    const Dd = X.rows('districts'), A = X.rows('acs');
    const sl = S.level === 'state' ? null : X.slug();
    const gid = sl ? 'geo_' + sl : 'geo_state';
    el.setAttribute('data-source', sl ? ['geo_' + sl, 'villages_' + sl, 'acs', 'districts'].join(' ') : 'geo_state districts');
    const G = X.geo(gid), V = sl ? X.rows('villages_' + sl) : [];
    const st = dash.data(gid).status;
    if (st !== 'loading') el.classList.remove('dash-skeleton');
    svg.selectAll('*').remove();
    if (!G || !V || !A || !Dd) { svg.attr('height', 60); svg.append('text').attr('x', 10).attr('y', 30).style('fill', 'var(--color-fg-muted)').text(st === 'error' ? 'The map data failed to load.' : 'Loading map…'); return; }
    const w = el.clientWidth || 600, h = Math.max(380, Math.min(700, Math.round(w * 0.95)));
    svg.attr('viewBox', `0 0 ${w} ${h}`).attr('height', h);
    const F = G.features, by = (l) => F.filter((f) => f.properties.layer === l);
    const vrow = new Map(V.map((r) => [r.vid, r]));
    const acsP = by('ac').filter((f) => f.properties.plan === S.plan);
    const showTip = (ev, lines) => { const [mx, my] = d3.pointer(ev, el); tip.style('display', null).style('left', Math.max(0, Math.min(mx + 12, w - 240)) + 'px').style('top', (my + 12) + 'px'); tip.selectAll('*').remove(); lines.forEach((t, i) => tip.append('div').style('font-weight', i ? null : 600).text(t)); };
    const hide = () => tip.style('display', 'none');
    let focus, label = 'Map';
    if (S.level === 'state') focus = by('district');
    else if (S.level === 'district') focus = acsP;
    else if (S.level === 'ac') focus = acsP.filter((f) => +f.properties.no === +S.ac);
    else focus = by('mandal').filter((f) => f.properties.name === S.mandal);
    if (!focus.length) focus = acsP.length ? acsP : F;
    const proj = d3.geoMercator().fitExtent([[12, 12], [w - 12, h - 12]], {type: 'FeatureCollection', features: focus});
    const path = d3.geoPath(proj);
    const g = svg.append('g');
    const lab = (sel) => sel.attr('text-anchor', 'middle').style('pointer-events', 'none').style('fill', 'var(--color-fg)').style('paint-order', 'stroke').style('stroke', 'var(--color-bg)').style('stroke-width', 3);
    const resCol = (a) => a && a.reservation === 'SC' ? 'var(--color-warn)' : a && a.reservation === 'ST' ? 'var(--color-ok)' : 'var(--color-fg)';
    if (S.level === 'state') {
      const drow = new Map(Dd.map((d) => [d.district, d]));
      const ready = (f) => drow.get(f.properties.name) && drow.get(f.properties.name).status === 'Plans ready';
      label = 'Map of the 28 districts of Andhra Pradesh with their seat counts';
      g.selectAll('path').data(focus).join('path').attr('d', path)
        .style('fill', (f) => ready(f) ? X.color((+(drow.get(f.properties.name) || {}).order || 1)) : 'var(--cds-chart-muted)').style('fill-opacity', (f) => ready(f) ? .55 : .3)
        .style('stroke', 'var(--color-bg)').style('stroke-width', 1.2)
        .on('mousemove', (ev, f) => { const d = drow.get(f.properties.name); showTip(ev, [f.properties.name, d ? 'Population ' + X.inr(d.pop) + ' · ' + d.seats + ' seats' : '', d ? 'SC seats ' + d.sc_seats + ' · ST seats ' + d.st_seats : '', d ? d.status : '']); })
        .on('mouseleave', hide)
        .on('click', (ev, f) => { if (ready(f)) X.openDistrict(f.properties.name); });
      lab(g.selectAll('text').data(focus).join('text').attr('transform', (f) => `translate(${path.centroid(f)})`).attr('dy', '.35em').style('font-size', '11px').style('font-weight', 600))
        .text((f) => drow.get(f.properties.name) ? drow.get(f.properties.name).seats : '');
    } else if (S.level === 'district') {
      label = 'Map of ' + S.district + ' district showing ' + acsP.length + ' ACs';
      g.selectAll('path.ac').data(acsP).join('path').attr('class', 'ac').attr('d', path)
        .style('fill', (f) => X.color(f.properties.no)).style('fill-opacity', (f) => X.opac(f.properties.no))
        .on('mousemove', (ev, f) => { const a = X.acRow(f.properties.no); showTip(ev, a ? [a.ac_no + '. ' + a.ac_name + (a.reservation ? ' (' + a.reservation + ')' : ''), 'Population ' + X.inr(a.pop) + ' (' + X.pct(a.dev, true) + ')', a.mandals] : ['AC ' + f.properties.no]); })
        .on('mouseleave', hide).on('click', (ev, f) => X.go({level: 'ac', ac: +f.properties.no, mandal: null, vid: null}));
      g.selectAll('path.m').data(by('mandal')).join('path').attr('class', 'm').attr('d', path).style('fill', 'none').style('stroke', 'var(--color-fg-muted)').style('stroke-width', .6).style('pointer-events', 'none');
      g.selectAll('path.b').data(acsP).join('path').attr('class', 'b').attr('d', path).style('fill', 'none').style('pointer-events', 'none')
        .style('stroke', (f) => resCol(X.acRow(f.properties.no))).style('stroke-width', (f) => { const a = X.acRow(f.properties.no); return a && a.reservation ? 2.8 : 2; });
      lab(g.selectAll('text').data(acsP).join('text').attr('transform', (f) => `translate(${path.centroid(f)})`).attr('dy', '.35em').style('font-size', w < 500 ? '10px' : '12px').style('font-weight', 600))
        .text((f) => { const a = X.acRow(f.properties.no); return a ? a.ac_no + '. ' + a.ac_name : f.properties.no; });
    } else {
      const vf = by('village');
      const mine = S.level === 'ac' ? vf.filter((f) => { const r = vrow.get(f.properties.vid); return r && +r[S.plan] === +S.ac; })
                                    : vf.filter((f) => { const r = vrow.get(f.properties.vid); return r && r.mandal === S.mandal; });
      label = S.level === 'ac' ? 'Map of AC ' + S.ac + ' with ' + mine.length + ' villages' : 'Map of ' + S.mandal + ' mandal with ' + mine.length + ' villages';
      g.selectAll('path.o').data(acsP.filter((f) => S.level !== 'ac' || +f.properties.no !== +S.ac)).join('path').attr('class', 'o').attr('d', path)
        .style('fill', 'var(--cds-chart-muted)').style('fill-opacity', .18).style('stroke', 'none')
        .on('click', (ev, f) => X.go({level: 'ac', ac: +f.properties.no, mandal: null, vid: null}));
      const mandals = [...new Set(mine.map((f) => vrow.get(f.properties.vid).mandal))].sort();
      const moved = (r) => S.level !== 'ac' && +r['moved_' + S.plan] === 1;
      g.selectAll('path.v').data(mine).join('path').attr('class', 'v').attr('d', path)
        .style('fill', (f) => { const r = vrow.get(f.properties.vid); return S.level === 'ac' ? X.color(mandals.indexOf(r.mandal) + 1) : X.color(r[S.plan]); })
        .style('fill-opacity', (f) => S.level === 'village' && f.properties.vid !== S.vid ? .3 : .65)
        .style('stroke', (f) => { const r = vrow.get(f.properties.vid); if (f.properties.vid === S.vid) return 'var(--color-fg)'; return moved(r) ? 'var(--color-warn)' : 'var(--color-bg)'; })
        .style('stroke-width', (f) => { const r = vrow.get(f.properties.vid); return f.properties.vid === S.vid ? 3 : (moved(r) ? 1.6 : .5); })
        .style('stroke-dasharray', (f) => moved(vrow.get(f.properties.vid)) ? '3,2' : null)
        .on('mousemove', (ev, f) => { const r = vrow.get(f.properties.vid); const a = X.acRow(r[S.plan]); showTip(ev, [r.village + (r.type === 'Town' ? ' (town)' : ''), r.part || '', 'Population ' + X.inr(r.pop) + ' · SC ' + X.inr(r.sc) + ' · ST ' + X.inr(r.st), r.mandal + ' mandal', a ? 'AC ' + a.ac_no + ' ' + a.ac_name : ''].filter(Boolean)); })
        .on('mouseleave', hide)
        .on('click', (ev, f) => { const r = vrow.get(f.properties.vid); if (S.level === 'ac') X.go({level: 'mandal', mandal: r.mandal, vid: null}); else X.go({level: 'village', mandal: r.mandal, vid: r.vid}); });
      g.selectAll('path.mm').data(by('mandal').filter((f) => S.level === 'ac' ? mandals.includes(f.properties.name) : f.properties.name === S.mandal)).join('path').attr('class', 'mm').attr('d', path)
        .style('fill', 'none').style('stroke', 'var(--color-fg-muted)').style('stroke-width', 1).style('pointer-events', 'none');
      g.selectAll('path.b').data(acsP).join('path').attr('class', 'b').attr('d', path).style('fill', 'none').style('pointer-events', 'none')
        .style('stroke', 'var(--color-fg)').style('stroke-width', (f) => S.level === 'ac' && +f.properties.no === +S.ac ? 2.8 : 1.6);
      if (S.level === 'ac') {
        lab(g.selectAll('text').data(by('mandal').filter((f) => mandals.includes(f.properties.name))).join('text')
          .attr('transform', (f) => `translate(${path.centroid(f)})`).style('font-size', '11px').style('font-weight', 600)).text((f) => f.properties.name);
      } else {
        const acsIn = [...new Set(mine.map((f) => vrow.get(f.properties.vid)[S.plan]))];
        acsIn.forEach((no) => { const fs = mine.filter((f) => vrow.get(f.properties.vid)[S.plan] === no); const c = path.centroid({type: 'FeatureCollection', features: fs}); const a = X.acRow(no);
          if (!isNaN(c[0])) lab(g.append('text').attr('transform', `translate(${c})`).style('font-size', '12px').style('font-weight', 700)).text(a ? 'AC ' + a.ac_no + ' ' + a.ac_name : 'AC ' + no); });
      }
    }
    svg.attr('aria-label', label);
  }
});
})();
