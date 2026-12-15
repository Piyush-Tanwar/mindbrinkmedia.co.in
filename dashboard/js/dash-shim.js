// Small stand-in for the claude.ai dashboard runtime: loads the files in /data and redraws the page.
window.dash = (() => {
  const cache = {}, draws = {}, calcs = {};
  const isJson = (id) => id === 'geo_state' || id.startsWith('geo_');
  let pending = false;
  const drawAll = () => Object.keys(draws).forEach(drawOne);
  const schedule = () => { if (!pending) { pending = true; setTimeout(() => { pending = false; drawAll(); }, 0); } };
  function load(id) {
    cache[id] = {status: 'loading', data: []};
    const f = 'data/' + id + (isJson(id) ? '.json' : '.csv');
    fetch(f).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + f); return isJson(id) ? r.json() : r.text().then((t) => d3.csvParse(t)); })
      .then((d) => { cache[id] = {status: 'ok', data: d}; schedule(); })
      .catch((e) => { cache[id] = {status: 'error', data: [], message: String(e)}; schedule(); });
  }
  function data(id) {
    if (calcs[id]) {
      const c = calcs[id], ins = c.inputs.map(data);
      if (ins.every((r) => r.status === 'ok')) return {status: 'ok', data: c.fn(...ins.map((r) => r.data))};
      return {status: ins.some((r) => r.status === 'error') ? 'error' : 'loading', data: null};
    }
    if (!cache[id]) load(id);
    return cache[id];
  }
  function drawOne(name) {
    const d = draws[name];
    document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
      try {
        if (typeof d === 'function') d(el);
        else { if (!el.__made) { el.replaceChildren(); el.__made = d.mount(el); } d.update(el, el.__made); }
      } catch (e) { console.error('draw ' + name, e); }
    });
  }
  function draw(name, fn) { if (fn === undefined) return drawOne(name); draws[name] = fn; schedule(); }
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawAll, 150); });
  return {data, draw, calc: (id, o) => { calcs[id] = o; }, onData: () => {}, setLink: () => {}, refresh: () => {},
    colors: ['#2a78d6', '#e8743b', '#19a979', '#ed4a7b', '#945ecf', '#13a4b4', '#d6a700', '#6f7f8f', '#c23b22', '#5b8c2a', '#b5578f', '#3d5a99']};
})();
