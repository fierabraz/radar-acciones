// ---------- Cartera 25% con rotación ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('ro-tab')) return;
  let H, A;
  try { [H, A] = await Promise.all(['historial.json', 'acciones.json'].map((f) => fetch(f).then((r) => r.json()))); } catch (e) { $('ro-hoy').textContent = 'No se pudieron cargar los datos.'; return; }
  const T = ['META', 'GOOGL', 'MSFT', 'AMZN'].filter((t) => H.series[t]);
  const by = Object.fromEntries(A.rows.map((a) => [a.ticker, a]));
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const short = (k) => { const [y, m] = k.split('-'); return MES[+m - 1] + ' ' + y.slice(2); };
  const usd = (v) => '$' + Math.round(v).toLocaleString('es-CL');
  const pct = (v, d = 1) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: d, maximumFractionDigits: d}) + '%';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at, txt) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; };
  const meses = H.series[T[0]].map((r) => r.mes).filter((m) => T.every((t) => H.series[t].some((x) => x.mes === m)));
  const cierre = (t, i) => H.series[t].find((x) => x.mes === meses[i]).cierre;
  const apertura = (t) => H.series[t].find((x) => x.mes === meses[0]).apertura;
  const spyS = H.indice.serie;
  const REGLAS = [
    {k: 'mom', n: 'A la que sube (tu idea)', c: '#2952cc'},
    {k: 'contra', n: 'A la que baja (al revés)', c: '#8b3fc7'},
    {k: 'rebal', n: 'Volver al 25% cada trimestre', c: '#12805c'},
    {k: 'hold', n: 'Sin mover', c: '#6b7280'},
    {k: 'spy', n: 'S&P 500', c: '#c27c0e'}];

  // Rendimiento de cada acción mirando "look" meses hacia atrás desde el índice i (cierre)
  const retorno = (t, i, look) => cierre(t, i) / (i - look >= 0 ? cierre(t, i - look) : apertura(t)) - 1;
  // Decide el movimiento según la regla, con los pesos actuales
  const decidir = (regla, ret, w, p, mn, mx) => {
    const orden = T.slice().sort((a, b) => ret[a] - ret[b]);
    const lo = orden[0], hi = orden[orden.length - 1];
    let de, a;
    if (regla === 'mom') { if (!(ret[lo] < 0 && ret[hi] > 0)) return null; de = lo; a = hi; }
    else { if (!(ret[hi] > 0 && ret[lo] < 0)) return null; de = hi; a = lo; }
    const amt = Math.min(p, w[de] - mn, mx - w[a]);
    return amt > 0.0001 ? {de, a, amt} : null;
  };
  const simular = (regla, o) => {
    const pts = [];
    if (regla === 'spy') {
      const ini = spyS.find((x) => x.mes === meses[0]).apertura;
      meses.forEach((m) => pts.push(o.monto * spyS.find((x) => x.mes === m).cierre / ini));
      const fin = o.monto * H.indice.precio / ini; pts.push(fin);
      return {pts, fin, movs: 0, w: null};
    }
    const sh = Object.fromEntries(T.map((t) => [t, o.monto / T.length / apertura(t)]));
    let movs = 0;
    meses.forEach((m, i) => {
      const px = Object.fromEntries(T.map((t) => [t, cierre(t, i)]));
      const val = Object.fromEntries(T.map((t) => [t, sh[t] * px[t]]));
      const tot = T.reduce((s, t) => s + val[t], 0);
      pts.push(tot);
      if (regla === 'rebal' && (i + 1) % 3 === 0) {
        let costo = 0;
        T.forEach((t) => { const d = tot / T.length - val[t]; if (d < 0) costo += -d * o.costo; });
        T.forEach((t) => { sh[t] = (tot - costo) / T.length / px[t]; });
        movs++;
      } else if (regla === 'mom' || regla === 'contra') {
        const ret = Object.fromEntries(T.map((t) => [t, retorno(t, i, o.look)]));
        const w = Object.fromEntries(T.map((t) => [t, val[t] / tot]));
        const d = decidir(regla, ret, w, o.p, o.mn, o.mx);
        if (d) { const usdM = d.amt * tot; sh[d.de] -= usdM / px[d.de]; sh[d.a] += usdM * (1 - o.costo) / px[d.a]; movs++; }
      }
    });
    const vf = Object.fromEntries(T.map((t) => [t, sh[t] * by[t].precio]));
    const fin = T.reduce((s, t) => s + vf[t], 0);
    pts.push(fin);
    return {pts, fin, movs, w: Object.fromEntries(T.map((t) => [t, vf[t] / fin]))};
  };
  const caida = (pts) => { let pk = pts[0], dd = 0; pts.forEach((v) => { pk = Math.max(pk, v); dd = Math.min(dd, v / pk - 1); }); return dd * 100; };
  const leer = () => ({
    monto: Math.max(1, parseFloat($('ro-monto').value) || 10000),
    p: Math.max(0.01, (parseFloat($('ro-p').value) || 5) / 100),
    look: +$('ro-look').value,
    mn: Math.max(0, (parseFloat($('ro-min').value) || 0) / 100),
    mx: Math.min(1, Math.max(0.25, (parseFloat($('ro-max').value) || 100) / 100)),
    costo: Math.max(0, (parseFloat($('ro-costo').value) || 0) / 100)});

  const draw = () => {
    const o = leer();
    const R = REGLAS.map((r) => ({...r, ...simular(r.k, o)}));
    // Tabla
    const tb = $('ro-tab').querySelector('tbody'); tb.replaceChildren();
    const mejor = Math.max(...R.map((r) => r.fin));
    R.forEach((r) => {
      const tr = el('tr'), td = el('td'); const dot = el('span', null, '● '); dot.style.color = r.c; td.append(dot, document.createTextNode(r.n));
      if (r.fin === mejor) td.append(document.createTextNode(' '), el('span', 'pill ok', 'mejor'));
      const g = (r.fin / o.monto - 1) * 100;
      tr.append(td, el('td', null, usd(r.fin)), el('td', g >= 0 ? 'ok' : 'bad', pct(g)), el('td', 'bad', pct(caida(r.pts))), el('td', null, r.k === 'spy' || r.k === 'hold' ? '—' : String(r.movs)),
        el('td', 'muted', r.w ? T.map((t) => t + ' ' + Math.round(r.w[t] * 100) + '%').join(' · ') : '—'));
      tb.append(tr);
    });
    // Gráfico
    const box = $('ro-chart'); box.replaceChildren();
    const W = box.clientWidth || 640, Hh = 260, ml = 64, mr = 16, mt = 12, mb = 28, n = meses.length + 1;
    const all = R.flatMap((r) => r.pts), lo = Math.min(...all) * 0.95, hi = Math.max(...all) * 1.03;
    const x = (i) => ml + i / (n - 1) * (W - ml - mr), y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (Hh - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img', 'aria-label': 'Valor de la cartera con cada regla'});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eee'}), sv('text', {x: ml - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7280'}, usd(v))); }
    const labels = [...meses.map(short), 'hoy'], step = Math.ceil(n / Math.max(2, Math.floor((W - ml - mr) / 60)));
    labels.forEach((l, i) => { if ((i % step === 0 && n - 1 - i >= step / 2) || i === n - 1) svg.append(sv('text', {x: x(i), y: Hh - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7280'}, l)); });
    svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(o.monto), y2: y(o.monto), stroke: '#9ca3af', 'stroke-dasharray': '4 4'}));
    R.slice().reverse().forEach((r) => svg.append(sv('polyline', {points: r.pts.map((v, i) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: r.c, 'stroke-width': r.k === 'mom' ? 3 : 2})));
    box.append(svg);
    $('ro-leg').textContent = 'Valor a cada fin de mes y hoy. Línea punteada: el monto inicial. ' + R.map((r) => `${r.c === '#2952cc' ? 'Azul' : r.c === '#8b3fc7' ? 'Morado' : r.c === '#12805c' ? 'Verde' : r.c === '#6b7280' ? 'Gris' : 'Naranjo'}: ${r.n}`).join(' · ') + '.';
    // Sensibilidad
    const sb = $('ro-sens').querySelector('tbody'); sb.replaceChildren();
    const fija = {hold: simular('hold', o).fin, rebal: simular('rebal', o).fin};
    [5, 10, 15, 20, 25].forEach((pp) => {
      const oo = {...o, p: pp / 100}, tr = el('tr');
      tr.append(el('td', null, pp + '%'));
      [simular('mom', oo).fin, simular('contra', oo).fin, fija.hold, fija.rebal].forEach((v) => { const g = (v / o.monto - 1) * 100; tr.append(el('td', g >= 0 ? 'ok' : 'bad', `${usd(v)} (${pct(g)})`)); });
      if (Math.abs(pp / 100 - o.p) < 1e-6) tr.style.fontWeight = '700';
      sb.append(tr);
    });
    // Qué haría hoy: desde 25% cada una, con el rendimiento al último precio
    const hoy = $('ro-hoy'); hoy.replaceChildren();
    const L = meses.length - 1;
    const retHoy = Object.fromEntries(T.map((t) => [t, by[t].precio / (L - (o.look - 1) >= 0 ? cierre(t, L - (o.look - 1)) : apertura(t)) - 1]));
    const desde = short(meses[L - (o.look - 1)]);
    const fila = el('p', 'warn', `Variación desde el cierre de ${desde} hasta hoy: ` + T.map((t) => `${t} ${pct(retHoy[t] * 100)}`).join(' · '));
    hoy.append(fila);
    const w0 = Object.fromEntries(T.map((t) => [t, 1 / T.length]));
    [['mom', 'A la que sube'], ['contra', 'A la que baja']].forEach(([k, n]) => {
      const d = decidir(k, retHoy, w0, o.p, o.mn, o.mx), it = el('div', 'item');
      it.append(el('div', 'l', n), el('div', 'v', d ? `Mover ${Math.round(d.amt * 1000) / 10}% de ${d.de} a ${d.a}` : 'No mover'),
        el('div', 'l', d ? `Con ${usd(o.monto)}: ${usd(d.amt * o.monto)}. Quedaría ${d.de} ${Math.round((0.25 - d.amt) * 100)}% y ${d.a} ${Math.round((0.25 + d.amt) * 100)}%.` : 'Ninguna bajó y otra subió a la vez, así que la regla no se activa.'));
      hoy.append(it);
    });
    const it = el('div', 'item'); it.append(el('div', 'l', 'Volver al 25%'), el('div', 'v', 'Revisar en el próximo trimestre'), el('div', 'l', 'Si alguna se aleja mucho del 25%, vender de la que subió y comprar la que quedó abajo.'));
    hoy.append(it);
  };
  ['ro-monto', 'ro-p', 'ro-min', 'ro-max', 'ro-costo'].forEach((id) => $(id).addEventListener('input', draw));
  $('ro-look').addEventListener('change', draw);
  new ResizeObserver(() => draw()).observe($('ro-chart'));
  draw();
})();
