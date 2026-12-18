(async () => {
  const $ = (id) => document.getElementById(id);
  let H, A;
  try {
    [H, A] = await Promise.all([fetch('historial.json').then((r) => r.json()), fetch('acciones.json').then((r) => r.json())]);
  } catch (e) { $('h-kpis').textContent = 'No se pudo cargar el historial.'; return; }
  const precioHoy = Object.fromEntries(A.rows.map((a) => [a.ticker, a.precio]));
  const nombre = Object.fromEntries(A.rows.map((a) => [a.ticker, a.empresa]));
  const S = H.series, tks = Object.keys(S);
  const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const label = (k) => { const [y, m] = k.split('-'); return MES[+m - 1] + ' ' + y; };
  const short = (k) => { const [y, m] = k.split('-'); return MES[+m - 1].slice(0, 3) + ' ' + y.slice(2); };
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pct = (v) => v == null ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const meses = [...new Set(tks.flatMap((t) => S[t].map((r) => r.mes)))].sort();
  meses.slice().reverse().forEach((m) => $('h-mes').add(new Option(label(m), m)));
  tks.forEach((t) => $('h-tk').add(new Option(`${t} · ${nombre[t] || t}`, t)));
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const item = (l, v, cls) => { const d = el('div', 'item'); d.append(el('div', 'l', l), el('div', 'v ' + (cls || ''), v)); return d; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, txt) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (txt != null) e.textContent = txt; return e; };

  const filaMes = (t, m) => {
    const s = S[t], i = s.findIndex((r) => r.mes === m);
    if (i < 0) return null;
    const r = s[i], base = i > 0 ? s[i - 1].cierre : r.apertura;
    return {ticker: t, ...r, rend: (r.cierre / base - 1) * 100, rango: (r.maximo - r.minimo) / r.apertura * 100,
      hoy: precioHoy[t] ? (precioHoy[t] / r.cierre - 1) * 100 : null, primerMes: i === 0 && t === 'SPCX'};
  };

  const barras = (rows) => {
    const box = $('h-barras'); box.replaceChildren();
    const W = box.clientWidth || 600, rh = 24, ml = 60, mr = 60, H2 = rows.length * rh + 10;
    const max = Math.max(...rows.map((r) => Math.abs(r.rend)), 1);
    const pad = 52, x0 = ml + pad + (W - ml - mr - 2 * pad) / 2, sc = (W - ml - mr - 2 * pad) / 2 / max;
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H2}`, width: '100%', role: 'img', 'aria-label': 'Rendimiento mensual por acción'});
    svg.append(sv('line', {x1: x0, x2: x0, y1: 0, y2: H2, stroke: '#bbb'}));
    rows.forEach((r, i) => {
      const y = 5 + i * rh, w = Math.abs(r.rend) * sc, pos = r.rend >= 0;
      svg.append(sv('text', {x: ml - 8, y: y + 15, 'text-anchor': 'end', 'font-size': 12, fill: '#333', 'font-weight': 'bold'}, r.ticker));
      svg.append(sv('rect', {x: pos ? x0 : x0 - w, y: y + 3, width: Math.max(w, 1), height: rh - 8, rx: 3, fill: pos ? '#2e8b57' : '#c0392b'}));
      svg.append(sv('text', {x: pos ? x0 + w + 4 : x0 - w - 4, y: y + 15, 'text-anchor': pos ? 'start' : 'end', 'font-size': 11, fill: '#444'}, pct(r.rend)));
    });
    box.append(svg);
  };

  const linea = (t, m) => {
    const box = $('h-linea'); box.replaceChildren();
    const n = +$('h-rango').value, s = n ? S[t].slice(-n) : S[t]; $('h-linea-t').textContent = `Precio de cierre mes a mes: ${nombre[t] || t} (${t})`;
    const W = box.clientWidth || 600, H2 = 230, ml = 56, mr = 16, mt = 14, mb = 28;
    const vals = s.map((r) => r.cierre), lo = Math.min(...s.map((r) => r.minimo)), hi = Math.max(...s.map((r) => r.maximo));
    const x = (i) => ml + (s.length === 1 ? 0 : i / (s.length - 1)) * (W - ml - mr);
    const y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (H2 - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H2}`, width: '100%', role: 'img', 'aria-label': `Precio mensual de ${t}`});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eee'})); svg.append(sv('text', {x: ml - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#666'}, '$' + Math.round(v))); }
    const step = Math.ceil(s.length / Math.max(2, Math.floor((W - ml - mr) / 60)));
    s.forEach((r, i) => { if ((i % step === 0 && s.length - 1 - i >= step / 2) || i === s.length - 1) svg.append(sv('text', {x: x(i), y: H2 - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#666'}, short(r.mes))); });
    s.forEach((r, i) => svg.append(sv('line', {x1: x(i), x2: x(i), y1: y(r.maximo), y2: y(r.minimo), stroke: '#c9d6f2', 'stroke-width': 4, 'stroke-linecap': 'round'})));
    svg.append(sv('polyline', {points: s.map((r, i) => `${x(i)},${y(r.cierre)}`).join(' '), fill: 'none', stroke: '#3b6fd8', 'stroke-width': 2}));
    const j = s.findIndex((r) => r.mes === m);
    if (j >= 0) { svg.append(sv('circle', {cx: x(j), cy: y(s[j].cierre), r: 5, fill: '#e67e22'})); svg.append(sv('text', {x: Math.min(Math.max(x(j), ml + 30), W - 40), y: y(s[j].cierre) - 9, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 'bold', fill: '#e67e22'}, usd(s[j].cierre))); }
    box.append(svg);
    box.append(el('p', 'warn', 'Línea: cierre de cada mes. Franja clara: rango entre el mínimo y el máximo del mes. Punto naranjo: el mes elegido.'));
  };

  const draw = () => {
    const m = $('h-mes').value, t = $('h-tk').value;
    const rows = tks.map((k) => filaMes(k, m)).filter(Boolean).filter((r) => !r.primerMes).sort((a, b) => b.rend - a.rend);
    const k = $('h-kpis'); k.replaceChildren();
    if (rows.length) {
      const avg = rows.reduce((s, r) => s + r.rend, 0) / rows.length, sube = rows.filter((r) => r.rend > 0).length;
      const vol = rows.slice().sort((a, b) => b.rango - a.rango)[0];
      k.append(item('Promedio del mes', pct(avg), avg >= 0 ? 'ok' : 'bad'),
        item('Mejor', `${rows[0].ticker} ${pct(rows[0].rend)}`, 'ok'),
        item('Peor', `${rows[rows.length - 1].ticker} ${pct(rows[rows.length - 1].rend)}`, 'bad'),
        item('Subieron', `${sube} de ${rows.length}`),
        item('Más movida', `${vol.ticker} (rango ${pct(vol.rango).replace('+', '')})`, 'mid'));
    }
    barras(rows);
    linea(t, m);
    const tb = document.querySelector('#h-tabla tbody'); tb.replaceChildren();
    tks.map((k2) => filaMes(k2, m)).filter(Boolean).sort((a, b) => b.rend - a.rend).forEach((r) => {
      const tr = el('tr');
      [r.ticker, usd(r.apertura), usd(r.cierre), usd(r.maximo), usd(r.minimo)].forEach((v) => tr.append(el('td', null, v)));
      tr.append(el('td', r.rend >= 0 ? 'ok' : 'bad', r.primerMes ? pct(r.rend) + ' (debut)' : pct(r.rend)), el('td', null, pct(r.rango).replace('+', '')), el('td', r.hoy >= 0 ? 'ok' : 'bad', pct(r.hoy)));
      tb.append(tr);
    });
  };
  $('h-mes').addEventListener('change', draw);
  $('h-tk').addEventListener('change', draw);
  $('h-rango').addEventListener('change', draw);
  let w = 0; new ResizeObserver(() => { const nw = $('h-barras').clientWidth; if (nw !== w) { w = nw; draw(); } }).observe($('h-barras'));
  draw();
})();
