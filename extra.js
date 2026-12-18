(async () => {
  const $ = (id) => document.getElementById(id);
  let H, A, E;
  try {
    [H, A, E] = await Promise.all(['historial.json', 'acciones.json', 'eventos.json'].map((f) => fetch(f).then((r) => r.json())));
  } catch (e) { return; }
  const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const label = (k) => { const [y, m] = k.split('-'); return MES[+m - 1] + ' ' + y; };
  const short = (k) => { const [y, m] = k.split('-'); return MES[+m - 1].slice(0, 3) + ' ' + y.slice(2); };
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pct = (v) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const item = (l, v, cls) => { const d = el('div', 'item'); d.append(el('div', 'l', l), el('div', 'v ' + (cls || ''), v)); return d; };
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at, txt) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; };
  const rows = A.rows, by = Object.fromEntries(rows.map((a) => [a.ticker, a]));
  const S = H.series, tks = Object.keys(S).filter((t) => by[t]);
  const IDX = H.indice;
  const precio = (t) => t === 'SPY' ? IDX.precio : by[t].precio;
  const serie = (t) => t === 'SPY' ? IDX.serie : S[t];
  const COL = ['#2952cc', '#12805c', '#c27c0e', '#8b3fc7'];

  // ---------- Simulador ----------
  const meses = [...new Set(tks.flatMap((t) => S[t].map((r) => r.mes)))].sort();
  meses.forEach((m) => $('s-desde').add(new Option(label(m), m)));
  $('s-desde').value = meses[Math.max(0, meses.length - 12)];
  $('s-tk').add(new Option(`Las ${tks.length} repartidas en partes iguales`, '*'));
  tks.forEach((t) => $('s-tk').add(new Option(`${t} · ${by[t].empresa}`, t)));
  const simular = (lista, monto, desde) => {
    const acc = Object.fromEntries(lista.map((t) => [t, 0])); let inv = 0; const pts = [];
    meses.filter((m) => m >= desde).forEach((m) => {
      lista.forEach((t) => { const r = serie(t).find((x) => x.mes === m); if (r) { acc[t] += (monto / lista.length) / r.cierre; } });
      inv += monto;
      const val = lista.reduce((s, t) => { const r = serie(t).find((x) => x.mes === m); return s + acc[t] * (r ? r.cierre : 0); }, 0);
      pts.push({mes: m, inv, val});
    });
    const hoy = lista.reduce((s, t) => s + acc[t] * precio(t), 0);
    pts.push({mes: 'hoy', inv, val: hoy});
    return {inv, hoy, pts};
  };
  const drawSim = () => {
    const monto = parseFloat($('s-monto').value) || 0, desde = $('s-desde').value, sel = $('s-tk').value;
    const lista = sel === '*' ? tks : [sel];
    const r = simular(lista, monto, desde), spy = $('s-spy').checked ? simular(['SPY'], monto, desde) : null;
    const out = $('s-res'); out.replaceChildren();
    const g = r.hoy - r.inv;
    out.append(item('Total invertido', usd(r.inv)), item('Valor hoy', usd(r.hoy), 'big'), item('Ganancia o pérdida', `${usd(g)} (${pct(g / r.inv * 100)})`, g >= 0 ? 'ok' : 'bad'));
    if (spy) { const gs = spy.hoy - spy.inv; out.append(item('Lo mismo en el S&P 500', `${usd(spy.hoy)} (${pct(gs / spy.inv * 100)})`, gs >= 0 ? 'ok' : 'bad')); }
    const box = $('s-chart'); box.replaceChildren();
    const W = box.clientWidth || 640, Hh = 240, ml = 64, mr = 16, mt = 12, mb = 28, P = r.pts;
    const all = [...P.map((p) => p.val), ...P.map((p) => p.inv), ...(spy ? spy.pts.map((p) => p.val) : [])];
    const lo = 0, hi = Math.max(...all) * 1.05;
    const x = (i) => ml + (P.length === 1 ? 0 : i / (P.length - 1)) * (W - ml - mr), y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (Hh - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img', 'aria-label': 'Evolución de la inversión mensual'});
    for (let k = 0; k <= 4; k++) { const v = hi * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eee'}), sv('text', {x: ml - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7280'}, '$' + Math.round(v).toLocaleString('es-CL'))); }
    const step = Math.ceil(P.length / Math.max(2, Math.floor((W - ml - mr) / 64)));
    P.forEach((p, i) => { if ((i % step === 0 && P.length - 1 - i >= step / 2) || i === P.length - 1) svg.append(sv('text', {x: x(i), y: Hh - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7280'}, p.mes === 'hoy' ? 'hoy' : short(p.mes))); });
    const line = (pts, key, color, dash) => svg.append(sv('polyline', {points: pts.map((p, i) => `${x(i)},${y(p[key])}`).join(' '), fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-dasharray': dash || ''}));
    line(P, 'inv', '#9ca3af', '4 4'); if (spy) line(spy.pts, 'val', '#c27c0e'); line(P, 'val', '#2952cc');
    box.append(svg);
    const leg = el('p', 'warn'); leg.textContent = 'Azul: valor de tu inversión · Gris punteado: lo que pusiste' + (spy ? ' · Naranjo: lo mismo en el S&P 500' : '');
    box.append(leg);
  };
  ['s-monto', 's-desde', 's-tk', 's-spy'].forEach((id) => $(id).addEventListener(id === 's-monto' ? 'input' : 'change', drawSim));
  new ResizeObserver(() => drawSim()).observe($('s-chart'));
  drawSim();

  // ---------- Comparación con S&P 500 ----------
  const ultimo = IDX.serie[IDX.serie.length - 1].mes;
  const idxMes = (n) => { const i = IDX.serie.length - 1 - n; return i >= 0 ? IDX.serie[i].mes : null; };
  const m3 = idxMes(2), m6 = idxMes(5), m12 = idxMes(11);
  const setH = (id, m, n) => { const th = $(id); if (th && m) th.textContent = `${n} meses (desde ${short(m)})`; };
  setH('h-c3', idxMes(3), 3); setH('h-c6', idxMes(6), 6); setH('h-c12', idxMes(12), 12);
  const ret = (t, n) => { const s = serie(t), m = idxMes(n), r = s.find((x) => x.mes === m); return r ? (precio(t) / r.cierre - 1) * 100 : null; };
  const tb = document.querySelector('#h-cmp tbody');
  if (tb) {
    const fila = (t, nombre, esIdx) => {
      const tr = el('tr'); const td0 = el('td'); const tk = el('span', 'tk', t); td0.append(tk, document.createTextNode(' ' + nombre)); tr.append(td0);
      [3, 6, 12].forEach((n) => { const v = ret(t, n); tr.append(el('td', v == null ? '' : v >= 0 ? 'ok' : 'bad', pct(v))); });
      if (esIdx) tr.append(el('td', 'muted', 'referencia'));
      else { const d = ret(t, 12) - ret('SPY', 12); tr.append(el('td', null)); const td = tr.lastChild; if (isFinite(d)) { const p = el('span', 'pill ' + (d >= 0 ? 'ok' : 'bad'), (d >= 0 ? 'Le gana por ' : 'Pierde por ') + pct(Math.abs(d)).replace('+', '') ); td.append(p); } else td.textContent = '—'; }
      return tr;
    };
    tks.forEach((t) => tb.append(fila(t, by[t].empresa)));
    tb.append(fila('SPY', IDX.nombre, true));
  }

  // ---------- Resultados y dividendos ----------
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const fmtF = (s) => { const [y, m, d] = s.split('-'); return `${+d} de ${MES[+m - 1]} de ${y}`; };
  const cont = $('ev-cards');
  if (cont) {
    tks.slice().sort((p, q) => ((E.resultados[p] || {}).fecha || '9').localeCompare((E.resultados[q] || {}).fecha || '9')).forEach((t) => {
      const a = by[t], r = E.resultados[t], dv = E.dividendos[t] || {trimestral: 0};
      const c = el('article', 'card co'); const h = el('h3'); h.append(el('span', 'tk big', t), document.createTextNode(' ' + a.empresa)); c.append(h);
      if (r) {
        const f = new Date(r.fecha + 'T00:00:00'), dias = Math.round((f - hoy) / 864e5);
        const st = el('div', 'stats');
        const cel = (l, v, cls) => { const d = el('div'); d.append(el('span', null, l)); const b = el('b', cls || null, v); d.append(b); return d; };
        st.append(cel('Próximos resultados', (() => { const [y, m, d] = r.fecha.split('-'); return `${+d} ${MES[+m - 1].slice(0, 3)} ${y}`; })()), cel('Faltan', dias >= 0 ? `${dias} días` : 'ya pasó', dias >= 0 && dias <= 7 ? 'mid' : null), cel('Periodo', r.periodo));
        c.append(st, el('p', 'muted', `${r.hora[0].toUpperCase() + r.hora.slice(1)} · ${r.confirmado ? 'Fecha confirmada' : 'Fecha estimada, aún sin confirmar'} · ${r.fuente}`));
      }
      const anual = dv.trimestral * 4, yld = anual / a.precio * 100;
      const st2 = el('div', 'stats');
      const cel2 = (l, v, cls) => { const d = el('div'); d.append(el('span', null, l), el('b', cls || null, v)); return d; };
      if (dv.trimestral > 0) st2.append(cel2('Dividendo trimestral', '$' + dv.trimestral.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 3})), cel2('Al año por acción', usd(anual)), cel2('Rendimiento', pct(yld).replace('+', '')));
      else st2.append(cel2('Dividendo', 'No paga'), cel2('Al año por acción', '$0,00'), cel2('Rendimiento', '0%'));
      c.append(st2);
      const extra = [dv.nota, dv.pago ? `Último pago: ${fmtF(dv.pago)}` : null, dv.fuente].filter(Boolean).join(' · ');
      c.append(el('p', 'muted', extra));
      const calc = el('div', 'pr up'); calc.append(el('b', null, 'Con 10 acciones'), el('p', null, dv.trimestral > 0 ? `recibirías ${usd(dv.trimestral * 10)} cada trimestre (${usd(anual * 10)} al año), antes de impuestos.` : 'no recibirías dividendos: la empresa reinvierte sus ganancias.'));
      c.append(calc);
      cont.append(c);
    });
    $('ev-nota').textContent = `Datos al ${fmtF(E.actualizado)}. Las fechas de resultados no confirmadas son estimaciones según el calendario habitual de cada empresa. En Mi cartera verás cuánto te pagarían en dividendos tus posiciones.`;
  }
  window.rxDividendos = E.dividendos;
  if (window.rxDrawPort) window.rxDrawPort();
})();
