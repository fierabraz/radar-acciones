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
    const nomInv = sel === '*' ? `Tus ${tks.length} acciones` : `Tu inversión en ${sel}`;
    const series = [
      {nombre: nomInv, corto: sel === '*' ? 'Tus acciones' : sel, desc: 'cuánto vale hoy lo que fuiste comprando', pts: r.pts, key: 'val', color: '#2952cc'},
      ...(spy ? [{nombre: 'S&P 500', corto: 'S&P 500', desc: 'lo mismo invertido en el índice', pts: spy.pts, key: 'val', color: '#c27c0e'}] : []),
      {nombre: 'Lo que pusiste', corto: 'Pusiste', desc: 'la suma de tus aportes, sin ganancia', pts: r.pts, key: 'inv', color: '#9ca3af', dash: '4 4'},
    ];
    const ley = el('div', 'sleg');
    series.forEach((s) => {
      const it = el('span', 'sleg-i');
      const ic = sv('svg', {width: 28, height: 10, 'aria-hidden': 'true'}); ic.append(sv('line', {x1: 1, x2: 27, y1: 5, y2: 5, stroke: s.color, 'stroke-width': 3, 'stroke-dasharray': s.dash || ''}));
      const b = el('b', null, s.nombre); b.style.color = s.color === '#9ca3af' ? '#6b7280' : s.color;
      it.append(ic, b, document.createTextNode(' = ' + s.desc));
      ley.append(it);
    });
    box.append(ley);
    const W = box.clientWidth || 640, ancho = W >= 520, Hh = 240, ml = 64, mr = ancho ? 170 : 92, mt = 12, mb = 28, P = r.pts;
    const all = series.flatMap((s) => s.pts.map((p) => p[s.key]));
    const lo = 0, hi = Math.max(...all) * 1.05;
    const x = (i) => ml + (P.length === 1 ? 0 : i / (P.length - 1)) * (W - ml - mr), y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (Hh - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img', 'aria-label': 'Evolución de la inversión mensual: ' + series.map((s) => s.nombre).join(', ')});
    for (let k = 0; k <= 4; k++) { const v = hi * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eee'}), sv('text', {x: ml - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7280'}, '$' + Math.round(v).toLocaleString('es-CL'))); }
    const step = Math.ceil(P.length / Math.max(2, Math.floor((W - ml - mr) / 64)));
    P.forEach((p, i) => { if ((i % step === 0 && P.length - 1 - i >= step / 2) || i === P.length - 1) svg.append(sv('text', {x: x(i), y: Hh - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7280'}, p.mes === 'hoy' ? 'hoy' : short(p.mes))); });
    [...series].reverse().forEach((s) => svg.append(sv('polyline', {points: s.pts.map((p, i) => `${x(i)},${y(p[s.key])}`).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2.5, 'stroke-dasharray': s.dash || ''})));
    {
      // Etiqueta al final de cada línea, separadas para que no se encimen
      const et = series.map((s) => ({s, v: s.pts[s.pts.length - 1][s.key]})).map((e) => ({...e, y0: y(e.v), yy: y(e.v)})).sort((a, b) => a.y0 - b.y0);
      const gap = 24;
      for (let i = 1; i < et.length; i++) if (et[i].yy - et[i - 1].yy < gap) et[i].yy = et[i - 1].yy + gap;
      const exceso = et.length ? et[et.length - 1].yy - (Hh - mb) : 0;
      if (exceso > 0) et.forEach((e) => { e.yy -= exceso; });
      for (let i = et.length - 2; i >= 0; i--) if (et[i + 1].yy - et[i].yy < gap) et[i].yy = et[i + 1].yy - gap;
      const xe = W - mr;
      et.forEach((e) => {
        const fill = e.s.color === '#9ca3af' ? '#6b7280' : e.s.color;
        svg.append(sv('circle', {cx: xe, cy: e.y0, r: 3.5, fill: e.s.color}));
        svg.append(sv('line', {x1: xe + 4, x2: xe + 10, y1: e.y0, y2: e.yy, stroke: e.s.color, 'stroke-width': 1}));
        svg.append(sv('text', {x: xe + 13, y: e.yy - 2, 'font-size': 11, 'font-weight': 700, fill}, ancho ? e.s.nombre : e.s.corto));
        svg.append(sv('text', {x: xe + 13, y: e.yy + 10, 'font-size': 11, fill}, ancho ? usd(e.v) : '$' + Math.round(e.v).toLocaleString('es-CL')));
      });
    }
    // Tocar o pasar el mouse: muestra el valor de cada línea en ese mes
    const guia = sv('line', {y1: mt, y2: Hh - mb, stroke: '#9ca3af', 'stroke-width': 1, visibility: 'hidden'});
    const pts = series.map((s) => sv('circle', {r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden'}));
    svg.append(guia, ...pts);
    box.style.position = 'relative';
    const tip = el('div', 'stip'); tip.hidden = true;
    const mover = (ev) => {
      const rc = svg.getBoundingClientRect(), px = (ev.clientX - rc.left) * W / rc.width;
      const i = Math.max(0, Math.min(P.length - 1, Math.round((px - ml) / ((W - ml - mr) / Math.max(1, P.length - 1)))));
      const xi = x(i);
      guia.setAttribute('x1', xi); guia.setAttribute('x2', xi); guia.setAttribute('visibility', 'visible');
      series.forEach((s, k) => { pts[k].setAttribute('cx', xi); pts[k].setAttribute('cy', y(s.pts[i][s.key])); pts[k].setAttribute('visibility', 'visible'); });
      tip.replaceChildren(el('b', null, P[i].mes === 'hoy' ? 'Hoy' : label(P[i].mes)));
      series.forEach((s) => { const f = el('div'); const d = el('span', 'stip-d'); d.style.background = s.color; f.append(d, document.createTextNode(`${s.nombre}: ${usd(s.pts[i][s.key])}`)); tip.append(f); });
      tip.hidden = false;
      const izq = xi * rc.width / W;
      tip.style.top = (rc.top - box.getBoundingClientRect().top + 4) + 'px';
      tip.style.left = Math.max(0, Math.min(izq + 10, box.clientWidth - tip.offsetWidth)) + 'px';
      if (izq + 10 + tip.offsetWidth > box.clientWidth) tip.style.left = Math.max(0, izq - 10 - tip.offsetWidth) + 'px';
    };
    const ocultar = () => { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); pts.forEach((c) => c.setAttribute('visibility', 'hidden')); };
    svg.addEventListener('pointermove', mover); svg.addEventListener('pointerdown', mover); svg.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') ocultar(); });
    svg.style.touchAction = 'pan-y';
    box.append(svg, tip);
    const nota = el('p', 'warn', 'Toca o pasa el mouse sobre el gráfico para ver cuánto valía cada línea ese mes.'); nota.style.margin = '4px 0 0';
    box.append(nota);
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

// ---------- Señal por empresa (usada en "Qué comprar" y "Qué cambió") ----------
const RX_NIV = [
  {min: 6, txt: 'Comprar', cls: 'ok', desc: 'Cumple la mayoría de los criterios.'},
  {min: 4.5, txt: 'Comprar de a poco', cls: 'ok', desc: 'Buena, pero con algún punto débil: mejor comprar en partes.'},
  {min: 3, txt: 'Esperar mejor precio', cls: 'mid', desc: 'Faltan razones para entrar ahora.'},
  {min: -9, txt: 'Evitar por ahora', cls: 'bad', desc: 'La mayoría de los criterios no acompañan.'}];
function rxSenal(a, H, E) {
  const pct = (v) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const IDX = H.indice, ref12 = IDX.serie[IDX.serie.length - 13];
  const spy12 = ref12 ? (IDX.precio / ref12.cierre - 1) * 100 : null;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const NIV = RX_NIV;
    const tot = a.compra + a.mantener + a.venta, alza = (a.objetivo_mediano / a.precio - 1) * 100, cons = a.compra / tot * 100;
    const de = Math.min(((a.mantener + a.venta) / tot) / 0.5, 1) * 100;
    const mv = a.cambio_6m_pct == null ? null : Math.min(Math.abs(a.cambio_6m_pct) / 50, 1) * 100;
    const rk = Math.round(mv == null ? de : 0.5 * mv + 0.5 * de);
    const s = (H.series[a.ticker] || []), r12 = s[s.length - 12] && ref12 && s.find((x) => x.mes === ref12.mes);
    const ret12 = r12 ? (a.precio / r12.cierre - 1) * 100 : null;
    const c = [];
    c.push({n: 'Potencial', p: alza >= 35 ? 2 : alza >= 20 ? 1 : 0, max: 2, v: `${pct(alza)} hasta el objetivo`});
    c.push({n: 'Consenso', p: cons >= 90 ? 2 : cons >= 75 ? 1 : 0, max: 2, v: `${Math.round(cons)}% dice comprar`});
    c.push({n: 'Riesgo', p: rk <= 20 ? 2 : rk <= 40 ? 1 : 0, max: 2, v: `índice ${rk}/100`});
    const m1 = a.cambio_1m_pct;
    c.push({n: 'Tendencia 1 mes', p: m1 == null ? 0 : m1 >= 0 ? 1 : m1 < -10 ? -1 : 0, max: 1, v: m1 == null ? 'sin dato' : `${pct(m1)} en el mes`});
    c.push({n: 'vs. S&P 500 (12 m)', p: ret12 != null && spy12 != null && ret12 > spy12 ? 1 : 0, max: 1, v: ret12 == null ? 'sin dato' : `${pct(ret12)} vs ${pct(spy12)}`});
    const total = c.reduce((t, x) => t + x.p, 0);
    let lvl = NIV.findIndex((n) => total >= n.min);
    const ev = (E.resultados || {})[a.ticker];
    let dias = null;
    if (ev) { dias = Math.round((new Date(ev.fecha + 'T00:00:00') - hoy) / 864e5); if (dias >= 0 && dias <= 7) lvl = Math.min(lvl + 1, NIV.length - 1); }
    return {a, c, total, lvl, dias, alza};
}

// ---------- ¿Qué comprar ahora? ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('sg-cards')) return;
  let H, A, E;
  try { [H, A, E] = await Promise.all(['historial.json', 'acciones.json', 'eventos.json'].map((f) => fetch(f).then((r) => r.json()))); } catch (e) { $('sg-top').textContent = 'No se pudieron cargar los datos.'; return; }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const pct = (v) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const num = (v) => v.toLocaleString('es-CL', {maximumFractionDigits: 1});
  const NIV = RX_NIV;
  const res = A.rows.map((a) => rxSenal(a, H, E)).sort((x, y) => y.total - x.total || y.alza - x.alza);

  const top = res[0], tn = NIV[top.lvl];
  const t = $('sg-top'); t.replaceChildren();
  t.append(el('span', 'kicker', 'Mejor posicionada hoy'));
  const h = el('h3'); h.append(el('span', 'tk big', top.a.ticker), document.createTextNode(' ' + top.a.empresa + ' '), el('span', 'pill ' + tn.cls, tn.txt)); t.append(h);
  const fuertes = top.c.filter((x) => x.p >= x.max && x.p > 0).map((x) => x.n[0].toLowerCase() + x.n.slice(1));
  const debiles = top.c.filter((x) => x.p <= 0).map((x) => x.n[0].toLowerCase() + x.n.slice(1));
  t.append(el('p', null, `Suma ${num(top.total)} de 8 puntos.` + (fuertes.length ? ` A favor: ${fuertes.join(', ')}.` : '') + (debiles.length ? ` En contra: ${debiles.join(', ')}.` : '')));
  const go = el('a', 'btn', 'Calcular cuántas comprar'); go.href = '#comprar'; go.addEventListener('click', () => { const s = $('c-tk'); if (s) { s.value = top.a.ticker; s.dispatchEvent(new Event('change')); } }); if (!($('comprar') || {}).hidden) t.append(go);

  const cont = $('sg-cards'); cont.replaceChildren();
  res.forEach((r, i) => {
    const n = NIV[r.lvl], c = el('article', 'card co sg');
    const h3 = el('h3'); h3.append(el('span', 'rank', '#' + (i + 1)), el('span', 'tk big', r.a.ticker), document.createTextNode(' ' + r.a.empresa)); c.append(h3);
    const head = el('div', 'sg-head'); head.append(el('span', 'pill big ' + n.cls, n.txt), el('b', 'score', `${num(r.total)}/8`)); c.append(head);
    const tr = el('div', 'track'); const fill = el('i'); fill.style.width = Math.max(0, r.total / 8 * 100) + '%'; fill.style.background = `var(--${n.cls})`; tr.append(fill); c.append(tr);
    c.append(el('p', 'muted', n.desc));
    const ul = el('ul', 'crit-list');
    r.c.forEach((x) => { const li = el('li', x.p > 0 ? 'si' : x.p < 0 ? 'no' : 'neu'); li.append(el('span', 'ic', x.p > 0 ? '✓' : x.p < 0 ? '✗' : '•'), el('span', null, x.n + ': '), el('b', null, x.v), el('em', null, ` (${x.p > 0 ? '+' : ''}${x.p})`)); ul.append(li); });
    c.append(ul);
    if (r.dias != null && r.dias >= 0 && r.dias <= 7) c.append(el('p', 'hint', `Presenta resultados en ${r.dias} días: la señal bajó un nivel por precaución.`));
    const b = el('a', 'btn ghost', 'Calcular cuántas comprar'); b.href = '#comprar'; b.addEventListener('click', () => { const s = $('c-tk'); if (s) { s.value = r.a.ticker; s.dispatchEvent(new Event('change')); } }); if (!($('comprar') || {}).hidden) c.append(b);
    cont.append(c);
  });
})();

// ---------- Proyección ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('pr-chart')) return;
  let H, A, E;
  try { [H, A, E] = await Promise.all(['historial.json', 'acciones.json', 'eventos.json'].map((f) => fetch(f).then((r) => r.json()))); } catch (e) { return; }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const item = (l, v, cls) => { const d = el('div', 'item'); d.append(el('div', 'l', l), el('div', 'v ' + (cls || ''), v)); return d; };
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pct = (v) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at, txt) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; };
  const by = Object.fromEntries(A.rows.map((a) => [a.ticker, a]));
  const tks = Object.keys(H.series).filter((t) => by[t]);
  tks.forEach((t) => $('pr-tk').add(new Option(`${t} · ${by[t].empresa}`, t)));
  const vol = (t) => {
    const s = H.series[t]; const r = [];
    for (let i = 1; i < s.length; i++) r.push(Math.log(s[i].cierre / s[i - 1].cierre));
    const m = r.reduce((a, b) => a + b, 0) / r.length;
    const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1));
    return sd / Math.sqrt(21);   // volatilidad diaria
  };
  const Phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
  // días hábiles desde la fecha del precio
  const habiles = (desde, n) => { const out = []; const d = new Date(desde + 'T12:00:00'); while (out.length < n) { d.setDate(d.getDate() + 1); if (d.getDay() % 6 !== 0) out.push(new Date(d)); } return out; };
  const draw = () => {
    const t = $('pr-tk').value, n = +$('pr-h').value, esc = +$('pr-esc').value, a = by[t], p0 = a.precio;
    const sd = vol(t), mu = esc ? Math.log(a.objetivo_mediano / p0) / 252 : 0;
    const dias = habiles(a.fecha_precio, n);
    const pts = [{d: new Date(a.fecha_precio + 'T12:00:00'), c: p0, l50: p0, h50: p0, l90: p0, h90: p0}];
    dias.forEach((d, i) => { const k = i + 1, m = mu * k, s = sd * Math.sqrt(k); pts.push({d, c: p0 * Math.exp(m), l50: p0 * Math.exp(m - 0.674 * s), h50: p0 * Math.exp(m + 0.674 * s), l90: p0 * Math.exp(m - 1.645 * s), h90: p0 * Math.exp(m + 1.645 * s)}); });
    const f = pts[pts.length - 1], sN = sd * Math.sqrt(n), pUp = 1 - Phi((0 - mu * n) / sN);
    const fin = dias[dias.length - 1].toLocaleDateString('es-CL', {day: 'numeric', month: 'short'});
    $('pr-t').textContent = `Rango probable de ${a.empresa} al ${fin}`;
    const out = $('pr-res'); out.replaceChildren();
    out.append(item('Precio actual', usd(p0)), item('Centro estimado', usd(f.c)), item('Rango 50%', `${usd(f.l50)} a ${usd(f.h50)}`), item('Rango 90%', `${usd(f.l90)} a ${usd(f.h90)}`), item('Prob. de terminar más arriba', Math.round(pUp * 100) + '%', pUp >= 0.5 ? 'ok' : 'bad'), item('Movimiento típico', '±' + pct(sN * 100).replace('+', ''), 'mid'));
    const ev = (E.resultados || {})[t];
    // gráfico: últimos 6 cierres mensuales + cono
    const box = $('pr-chart'); box.replaceChildren();
    const W = box.clientWidth || 640, Hh = 300, ml = 62, mr = 70, mt = 14, mb = 30;
    const hist = H.series[t].slice(-6).map((r) => ({d: new Date(r.mes + '-28T12:00:00'), v: r.cierre}));
    hist.push({d: pts[0].d, v: p0});
    const t0 = hist[0].d.getTime(), t1 = pts[pts.length - 1].d.getTime();
    const vals = [...hist.map((h) => h.v), f.l90, f.h90, ...pts.map((p) => p.h90)];
    const lo = Math.min(...vals) * 0.97, hi = Math.max(...vals) * 1.03;
    const tc = pts[0].d.getTime(), xc = ml + (W - ml - mr) * 0.35;
    const x = (d) => { const v = d.getTime(); if (v <= tc) return ml + (v - t0) / (tc - t0) * (xc - ml); let i = pts.findIndex((p) => p.d.getTime() >= v); if (i < 0) i = pts.length - 1; return xc + i / (pts.length - 1) * (W - mr - xc); }, y = (v) => mt + (1 - (v - lo) / (hi - lo)) * (Hh - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${Hh}`, width: '100%', role: 'img', 'aria-label': `Cono de proyección de ${t}`});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eee'}), sv('text', {x: ml - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7280'}, '$' + Math.round(v))); }
    const area = (k1, k2, fill, op) => svg.append(sv('path', {d: 'M' + pts.map((p) => `${x(p.d)},${y(p[k1])}`).join('L') + 'L' + pts.slice().reverse().map((p) => `${x(p.d)},${y(p[k2])}`).join('L') + 'Z', fill, 'fill-opacity': op}));
    area('h90', 'l90', '#2952cc', 0.12); area('h50', 'l50', '#2952cc', 0.25);
    svg.append(sv('polyline', {points: pts.map((p) => `${x(p.d)},${y(p.c)}`).join(' '), fill: 'none', stroke: '#2952cc', 'stroke-width': 2, 'stroke-dasharray': '5 4'}));
    svg.append(sv('polyline', {points: hist.map((h) => `${x(h.d)},${y(h.v)}`).join(' '), fill: 'none', stroke: '#111827', 'stroke-width': 2.2}));
    svg.append(sv('line', {x1: x(pts[0].d), x2: x(pts[0].d), y1: mt, y2: Hh - mb, stroke: '#9ca3af', 'stroke-dasharray': '2 3'}));
    svg.append(sv('text', {x: x(pts[0].d) + 4, y: mt + 22, 'font-size': 10, fill: '#6b7280'}, 'último precio'));
    svg.append(sv('circle', {cx: x(pts[0].d), cy: y(p0), r: 4, fill: '#111827'}));
    let evIn = false;
    if (ev) { const fe = new Date(ev.fecha + 'T12:00:00'); if (fe > pts[0].d && fe <= pts[pts.length - 1].d) { evIn = true; svg.append(sv('line', {x1: x(fe), x2: x(fe), y1: mt, y2: Hh - mb, stroke: '#c27c0e', 'stroke-width': 1.5})); svg.append(sv('text', {x: x(fe) - 4, y: Hh - mb - 6, 'text-anchor': 'end', 'font-size': 10, fill: '#c27c0e', 'font-weight': 700}, 'resultados')); } }
    [['h90', '90%'], ['h50', '50%'], ['l50', ''], ['l90', '']].forEach(([k]) => svg.append(sv('text', {x: W - mr + 6, y: y(f[k]) + 4, 'font-size': 10, fill: '#2952cc'}, usd(f[k]))));
    const fmtD = (d) => d.toLocaleDateString('es-CL', {day: 'numeric', month: 'short'});
    [hist[0].d, pts[0].d, pts[Math.floor(pts.length / 2)].d, pts[pts.length - 1].d].forEach((d, i) => svg.append(sv('text', {x: x(d), y: Hh - 8, 'text-anchor': i === 0 ? 'start' : i === 3 ? 'end' : 'middle', 'font-size': 10, fill: '#6b7280'}, fmtD(d))));
    svg.append(sv('text', {x: (ml + xc) / 2, y: mt + 10, 'text-anchor': 'middle', 'font-size': 10, fill: '#9ca3af'}, 'últimos meses'));
    box.append(svg);
    $('pr-leg').textContent = 'Negro: precio real (cierres mensuales y precio actual) · Azul punteado: centro estimado · Franja oscura: 50% de probabilidad · Franja clara: 90%' + (evIn ? ' · Línea naranja: fecha estimada de resultados, cuando el precio suele moverse más de lo normal.' : '');
  };
  ['pr-tk', 'pr-h', 'pr-esc'].forEach((id) => $(id).addEventListener('change', draw));
  let w = 0; new ResizeObserver(() => { const nw = $('pr-chart').clientWidth; if (nw !== w) { w = nw; draw(); } }).observe($('pr-chart'));
  draw();
})();

// ---------- Qué cambió desde la actualización anterior ----------
(async () => {
  const box = document.getElementById('cambios');
  if (!box) return;
  let H, A, E, P;
  try { [H, A, E, P] = await Promise.all(['historial.json', 'acciones.json', 'eventos.json', 'anterior.json'].map((f) => fetch(f).then((r) => r.json()))); } catch (e) { box.remove(); return; }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const MES = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  const f = (s) => { const [y, m, d] = s.split('-'); return `${+d} ${MES[+m - 1]}`; };
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pct = (v) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {minimumFractionDigits: 1, maximumFractionDigits: 1}) + '%';
  const prev = Object.fromEntries(P.rows.map((r) => [r.ticker, r]));
  const filas = A.rows.filter((a) => prev[a.ticker]);
  if (!filas.length) { box.remove(); return; }
  const desde = P.rows[0].fecha_precio, hasta = filas[0].fecha_precio;
  box.append(el('h3', null, `Qué cambió del ${f(desde)} al ${f(hasta)}`));
  const ul = el('ul', 'cambios');
  filas.forEach((a) => {
    const b = prev[a.ticker], ch = (a.precio / b.precio - 1) * 100;
    const sa = RX_NIV[rxSenal(a, H, E).lvl], sb = RX_NIV[rxSenal({...a, ...b, ticker: a.ticker}, H, E).lvl];
    const li = el('li');
    li.append(el('span', 'tk', a.ticker), el('b', null, ' ' + usd(a.precio) + ' '), el('span', ch >= 0 ? 'ok' : 'bad', pct(ch)));
    const notas = [];
    notas.push(sa !== sb ? `señal: ${sb.txt} → ${sa.txt}` : `señal sigue en ${sa.txt}`);
    if (a.compra !== b.compra || a.mantener !== b.mantener || a.venta !== b.venta) notas.push(`analistas: ${b.compra}/${b.mantener}/${b.venta} → ${a.compra}/${a.mantener}/${a.venta} (comprar/mantener/vender)`);
    if (a.objetivo_mediano !== b.objetivo_mediano) notas.push(`objetivo: ${usd(b.objetivo_mediano)} → ${usd(a.objetivo_mediano)}`);
    li.append(el('span', 'muted', ' · ' + notas.join(' · ')));
    ul.append(li);
  });
  box.append(ul);
})();
