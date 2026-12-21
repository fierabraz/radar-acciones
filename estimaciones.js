// ---------- Panel de estimaciones (modelo año a año, estilo TIKR + planilla del curso) ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('es-tabla')) return;
  let D;
  try { D = await fetch('estimaciones.json').then((r) => r.json()); } catch (e) { $('es-hoy').textContent = 'No se pudieron cargar los datos.'; return; }
  const B = D.base, S0 = D.supuestos, X = D.extra || {}, MESES = D.meses || {}, ANIOS = S0.anios, N = ANIOS.length;
  const T = Object.keys(B);
  const ESC = [['pes', 'Pesimista', '#c4314b'], ['base', 'Base', '#2952cc'], ['opt', 'Optimista', '#12805c']];
  const IN = {crec: 'Crecimiento de ventas (%)', margen: 'Margen operativo (%)', imp: 'Impuestos (%)', acc: 'Cambio de acciones (%)', payout: 'Dividendos: % de la utilidad', per: 'PER',
    capex: 'CapEx de mantenimiento / ventas (%)', pfcf: 'EV / FCF (múltiplo del flujo de caja libre)', mocf: 'EV / OCF', mebitda: 'EV / EBITDA', mebit: 'EV / EBIT'};
  const MET = {prom: 'Promedio de los cinco', per: 'PER ex cash', fcf: 'EV / FCF', ocf: 'EV / OCF', ebitda: 'EV / EBITDA', ebit: 'EV / EBIT'};
  const METS = ['per', 'fcf', 'ocf', 'ebitda', 'ebit'], MX = {per: 'per', fcf: 'pfcf', ocf: 'mocf', ebitda: 'mebitda', ebit: 'mebit'};
  const NIV = [['No comprar', 'bad'], ['Esperar', 'mid'], ['Comprar de a poco', 'ok'], ['Comprar', 'ok']];
  const KEY = 'radar-estimaciones-v2';
  const num = (v, d = 0) => v.toLocaleString('es-CL', {minimumFractionDigits: d, maximumFractionDigits: d});
  const usd = (v, d = 2) => (v < 0 ? '-$' : '$') + num(Math.abs(v), d);
  const pct = (v, d = 1) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + num(v, d) + '%';
  const pp = (v, d = 1) => v == null || !isFinite(v) ? '—' : num(v, d) + '%';
  const mm = (v) => 'US$' + num(v / 1000, 0) + ' mil M';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const copia = (o) => JSON.parse(JSON.stringify(o));
  const fechaCorta = (s) => { const [y, m, d] = s.split('-'); return `${+d}-${m}-${y}`; };

  // Supuestos compactos -> año por año (igual que build/estimaciones.py)
  const expandir = (b, s) => {
    const lin = (a, z, i) => +(a + (z - a) * i / (N - 1)).toFixed(2);
    const r = (v) => Array(N).fill(v);
    return {crec: ANIOS.map((_, i) => lin(s.crec_ini, s.crec_fin, i)),
      margen: ANIOS.map((_, i) => +(b.margen_ebit + (s.margen_ebit - b.margen_ebit) * (i + 1) / N).toFixed(2)),
      imp: r(s.impuesto), acc: r(s.acciones), payout: r(s.payout), per: r(s.per),
      capex: Array.isArray(s.capex_mant) ? s.capex_mant.slice() : r(s.capex_mant != null ? s.capex_mant : b.da_pct || 0), pfcf: r(s.pfcf != null ? s.pfcf : s.per),
      mocf: r(s.ev_ocf != null ? s.ev_ocf : s.per), mebitda: r(s.ev_ebitda != null ? s.ev_ebitda : s.per), mebit: r(s.ev_ebit != null ? s.ev_ebit : s.per)};
  };
  const partida = (t) => {
    const e = {prob: copia(S0.prob), tesis: '', met: S0.empresas[t].metodo || 'prom', met_txt: S0.empresas[t].metodo_txt || ''};
    ESC.forEach(([k]) => { e[k] = {x: expandir(B[t], S0.empresas[t][k]), nota: S0.empresas[t][k].nota || ''}; });
    return e;
  };
  let E = Object.fromEntries(T.map((t) => [t, partida(t)])), ret = S0.retorno_objetivo, tk = T[0], esc = 'base';
  const valido = (e) => e && ESC.every(([k]) => e[k] && e[k].x && Object.keys(IN).every((c) => Array.isArray(e[k].x[c]) && e[k].x[c].length === N));
  // estimaciones guardadas antes de Cash Flow: se completan con los supuestos de partida de CapEx y P/FCF
  const completar = (t, e) => { if (!e) return e; const p0 = partida(t); ESC.forEach(([k]) => { if (e[k] && e[k].x) ['capex', 'pfcf', 'mocf', 'mebitda', 'mebit'].forEach((c) => { if (!Array.isArray(e[k].x[c])) e[k].x[c] = p0[k].x[c]; }); });
    if (!MET[e.met]) { e.met = p0.met; e.met_txt = e.met_txt || p0.met_txt; } return e; };
  const cargar = (s) => { if (!s) return; T.forEach((t) => { if (s.E && valido(completar(t, s.E[t]))) E[t] = s.E[t]; }); ret = s.ret || ret; tk = T.includes(s.tk) ? s.tk : tk; };
  try { cargar(JSON.parse(localStorage.getItem(KEY))); } catch (e) {}
  const q = new URLSearchParams(location.search).get('e');
  if (q) { try { cargar(JSON.parse(decodeURIComponent(escape(atob(q))))); } catch (e) {} }
  const guardar = () => localStorage.setItem(KEY, JSON.stringify({E, ret, tk}));

  // ---------- cálculo ----------
  const proyectar = (b, x, met) => {
    let v = b.ventas_udm, a = b.acciones_mill, dac = 0; const out = [];
    ANIOS.forEach((y, i) => {
      v *= 1 + x.crec[i] / 100; a *= 1 + x.acc[i] / 100;
      const ebit = v * x.margen[i] / 100, u = ebit * (1 - x.imp[i] / 100), bpa = u / a, dps = bpa * x.payout[i] / 100;
      dac += dps;
      const ebitda = ebit + v * (b.da_pct || 0) / 100, impuestos = ebit * x.imp[i] / 100, capex = v * x.capex[i] / 100, fcf = ebitda - impuestos - capex;
      const ocf = ebitda - impuestos, base_ = {per: u, fcf, ocf, ebitda, ebit}, precios = {};
      METS.forEach((m) => { precios[m] = (base_[m] * x[MX[m]][i] + b.caja_neta) / a; });
      const p_per = precios.per, p_fcf = precios.fcf;
      const precio = precios[met] != null ? precios[met] : METS.reduce((s2, m) => s2 + precios[m], 0) / METS.length, tot = (precio + dac) / b.precio;
      out.push({anio: y, ventas: v, crec: x.crec[i], ebit, margen: x.margen[i], imp: x.imp[i], utilidad: u, acciones: a, acc: x.acc[i], bpa, dps, payout: x.payout[i],
        ebitda, impuestos, capex, capex_pct: x.capex[i], fcf, ocf, precios, fcfps: fcf / a, pfcf: x.pfcf[i], precio_per: p_per, precio_fcf: p_fcf,
        per: x.per[i], precio, div_acum: dac, total: (tot - 1) * 100, irr: tot > 0 ? (Math.pow(tot, 1 / (i + 1)) - 1) * 100 : -100});
    });
    return out;
  };
  const resumen = (t) => {
    const b = B[t], e = E[t], r = {};
    ESC.forEach(([k]) => { const f = proyectar(b, e[k].x, e.met); r[k] = {filas: f, precio: f[N - 1].precio, div: f[N - 1].div_acum}; });
    const w = ESC.reduce((s, [k]) => s + (+e.prob[k] || 0), 0) || 1;
    r.pond = {precio: ESC.reduce((s, [k]) => s + r[k].precio * (+e.prob[k] || 0), 0) / w, div: ESC.reduce((s, [k]) => s + r[k].div * (+e.prob[k] || 0), 0) / w};
    [...ESC.map(([k]) => k), 'pond'].forEach((k) => {
      const v = r[k].precio + r[k].div;
      r[k].total = (v / b.precio - 1) * 100;
      r[k].ret = v > 0 ? (Math.pow(v / b.precio, 1 / N) - 1) * 100 : -100;
      r[k].compra = v / Math.pow(1 + ret / 100, N);
    });
    return r;
  };
  const alertas = (t) => {
    const b = B[t], x = X[t] || {}, out = [], hoy = new Date(), semana = new Date(hoy - 7 * 864e5).toISOString().slice(0, 10);
    (x.noticias || []).filter((n) => n.impacto === 'negativo' && n.fecha >= semana).forEach((n) => out.push({txt: `Noticia negativa (${fechaCorta(n.fecha)}): ${n.titulo}`, url: n.url, fuente: n.fuente}));
    if (b.cambio_7d_pct != null && b.cambio_7d_pct <= -5) out.push({txt: `Cayó ${num(-b.cambio_7d_pct, 1)}% en la última semana.`});
    const rs = x.resultados;
    if (rs && rs.fecha) { const dias = Math.ceil((new Date(rs.fecha + 'T12:00:00') - hoy) / 864e5); if (dias >= 0 && dias <= 7) out.push({txt: `Presenta resultados (${rs.periodo}) el ${fechaCorta(rs.fecha)}: el precio puede moverse fuerte.`}); }
    return out;
  };
  const senal = (t, r) => {
    const v = r.pond.ret, base = v >= ret ? 3 : v >= ret - 5 ? 2 : v >= 0 ? 1 : 0, al = alertas(t);
    return {nivel: Math.max(0, base - (al.length ? 1 : 0)), base, al};
  };

  // ---------- pintar ----------
  T.forEach((t) => $('es-tk').add(new Option(`${t} · ${B[t].empresa}`, t)));
  Object.entries(MET).forEach(([k, n]) => $('es-met').add(new Option(n, k)));
  $('es-tk').value = tk; $('es-ret').value = ret; $('es-met').value = E[tk].met;
  const item = (l, v, s, cls) => { const d = el('div', 'item'); d.append(el('span', 'l', l), el('span', 'v' + (cls ? ' ' + cls : ''), v)); if (s) d.append(el('small', 'muted', s)); return d; };

  const pintarHoy = () => {
    const b = B[tk], c = (X[tk] || {}).curso;
    const its = [
      item('Precio de hoy', usd(b.precio), `cierre ${fechaCorta(b.fecha_precio)}` + (b.cambio_7d_pct != null ? ` · ${pct(b.cambio_7d_pct)} en la semana` : '')),
      item('PER actual', num(b.per_actual, 1) + 'x', 'precio ÷ utilidad por acción (12 meses)'),
      item('Ventas últimos 12 meses', mm(b.ventas_udm), `${pct(b.crec_ultimo_anio)} en ${b.ultimo_anio}; ${pct(b.crec_hist)} al año desde ${b.primer_anio}`),
      item('Margen operativo', pp(b.margen_ebit), `promedio ${b.primer_anio}–${b.ultimo_anio}: ${pp(b.margen_ebit_hist)}`),
      item('Acciones', num(b.acciones_mill, 0) + ' M', b.caja_neta >= 0 ? `caja neta ${mm(b.caja_neta)}` : `deuda neta ${mm(-b.caja_neta)}`),
      item('Objetivo analistas (1 año)', usd(b.objetivo_analistas), 'mediana de Wall Street'),
    ];
    if (c) its.push(item('Tu planilla del curso: comprar bajo', usd(c.precio_compra_15, 0), `${c.multiplo} ${c.multiplo_objetivo}x · justo 2031 ${usd(c.precio_justo['2031'], 0)} (${fechaCorta(c.fecha)})`));
    $('es-hoy').replaceChildren(...its);
    $('es-origen').textContent = (S0.empresas[tk].origen || '') + ' ' + (b.corte_udm || '');
  };

  const pintarVeredicto = (r) => {
    const b = B[tk], s = senal(tk, r), [txt, cls] = NIV[s.nivel];
    const box = el('div', 'es-v');
    box.append(el('span', 'pill big ' + cls, txt));
    const dif = b.precio / r.pond.compra - 1;
    box.append(el('p', null, `Con tus escenarios ponderados, ${b.empresa} valdría ${usd(r.pond.precio)} en ${ANIOS[N - 1]} (valorando por ${MET[E[tk].met]}; más ${usd(r.pond.div)} en dividendos): ${pct(r.pond.ret)} al año comprando hoy a ${usd(b.precio)}. ` +
      (dif <= 0 ? `Está ${num(-dif * 100, 0)}% bajo tu precio máximo de compra (${usd(r.pond.compra)}) para ganar ${num(ret)}% al año.` : `Para ganar ${num(ret)}% al año tendrías que comprarla bajo ${usd(r.pond.compra)}: hoy está ${num(dif * 100, 0)}% más cara.`)));
    if (s.nivel < s.base) box.append(el('p', 'muted', `Sin las alertas de abajo sería "${NIV[s.base][0]}".`));
    $('es-veredicto').replaceChildren(box);
    const wrap = el('div', 'es-al');
    wrap.append(el('h4', null, 'Alertas de la última semana'));
    if (!s.al.length) wrap.append(el('p', 'muted', 'Sin alertas: no hay noticias negativas registradas, caídas de 5% o más, ni resultados en los próximos 7 días.'));
    else { const ul = el('ul'); s.al.forEach((a) => { const li = el('li', null, '⚠ ' + a.txt + ' '); if (a.url) { const l = el('a', null, a.fuente || 'ver'); l.href = a.url; l.target = '_blank'; l.rel = 'noopener'; li.append(l); } ul.append(li); }); wrap.append(ul); }
    const nt = (X[tk] || {}).noticias || [];
    if (nt.length) {
      wrap.append(el('h4', null, 'Noticias recientes'));
      const ul = el('ul', 'es-nt');
      nt.forEach((n) => { const li = el('li'); li.append(el('span', 'pill ' + (n.impacto === 'negativo' ? 'bad' : n.impacto === 'positivo' ? 'ok' : ''), n.impacto || 'noticia'), ` ${fechaCorta(n.fecha)}: ${n.titulo} `);
        const l = el('a', null, n.fuente); l.href = n.url; l.target = '_blank'; l.rel = 'noopener'; li.append(l); ul.append(li); });
      wrap.append(ul);
    }
    $('es-alertas').replaceChildren(wrap);
  };

  const pintarResumen = (r) => {
    const b = B[tk], t = $('es-resumen'); t.replaceChildren();
    const h = el('tr'); h.append(el('th', null, ''), el('th', null, `Último año (${b.ultimo_anio})`), el('th', null, `Histórico ${b.primer_anio}–${b.ultimo_anio}`));
    ESC.forEach(([, n, c]) => { const th = el('th', null, n); th.style.color = c; h.append(th); }); h.append(el('th', null, 'Ponderado'));
    const th = el('thead'); th.append(h); t.append(th);
    const body = el('tbody');
    const cagr = (a, z) => a > 0 && z > 0 ? (Math.pow(z / a, 1 / N) - 1) * 100 : null;
    const bpa0 = (k) => b.ebit_udm * (1 - E[tk][k].x.imp[0] / 100) / b.acciones_mill;
    const fila = (lab, h1, h2, fn, pond, cls) => {
      const tr = el('tr'); tr.append(el('td', null, lab), el('td', null, h1), el('td', null, h2));
      ESC.forEach(([k]) => tr.append(el('td', cls ? cls(k) : '', fn(k))));
      tr.append(el('td', pond && cls ? cls('pond') : '', pond ? pond() : ''));
      body.append(tr);
    };
    const f = (k) => r[k].filas[N - 1];
    const pondP = (m) => { const w = ESC.reduce((s2, [k]) => s2 + (+E[tk].prob[k] || 0), 0) || 1; return ESC.reduce((s2, [k]) => s2 + f(k).precios[m] * (+E[tk].prob[k] || 0), 0) / w; };
    const pondK = (c) => { const w = ESC.reduce((s2, [k]) => s2 + (+E[tk].prob[k] || 0), 0) || 1; return ESC.reduce((s2, [k]) => s2 + f(k)[c] * (+E[tk].prob[k] || 0), 0) / w; };
    fila('Crecimiento de ventas (al año)', pct(b.crec_ultimo_anio), pct(b.crec_hist), (k) => pct(cagr(b.ventas_udm, f(k).ventas)));
    fila('Margen operativo', pp(b.margen_ebit_ultimo_anio), pp(b.margen_ebit_hist) + ' prom.', (k) => pp(f(k).margen) + ` en ${ANIOS[N - 1]}`);
    fila('Crecimiento utilidad por acción (al año)', pct(b.crec_bpa_ultimo_anio), pct(b.crec_bpa_hist), (k) => pct(cagr(bpa0(k), f(k).bpa)));
    fila('PER', num(b.per_actual, 1) + 'x hoy', '—', (k) => num(f(k).per, 1) + `x (${pct(cagr(b.per_actual, f(k).per))} al año)`);
    const fcf0 = B[tk].flujo.slice(-1)[0], fps0 = fcf0 && fcf0.ebitda != null ? (fcf0.ebitda - fcf0.imp - fcf0.da) / b.acciones_mill : null;
    fila('Crecimiento FCF por acción (al año)', '—', '—', (k) => pct(cagr(fps0, f(k).fcfps)));
    const met = E[tk].met;
    METS.forEach((m) => fila(`Precio ${ANIOS[N - 1]} por ${MET[m]}`, '—', '—', (k) => usd(f(k).precios[m]), () => usd(pondP(m)), met === m ? () => 'es-sel' : null));
    fila(`Precio objetivo ${ANIOS[N - 1]} (${MET[met]})`, '—', '—', (k) => usd(r[k].precio), () => usd(r.pond.precio), () => 'es-sel');
    fila('Dividendos acumulados', '—', '—', (k) => usd(r[k].div), () => usd(r.pond.div));
    fila('Retorno total', '—', '—', (k) => pct(r[k].total), () => pct(r.pond.total));
    fila('Retorno anual', '—', '—', (k) => pct(r[k].ret), () => pct(r.pond.ret), (k) => r[k].ret >= ret ? 'ok' : r[k].ret < 0 ? 'bad' : '');
    fila(`Precio máximo de compra (para ${num(ret)}% al año)`, '—', '—', (k) => usd(r[k].compra), () => usd(r.pond.compra), (k) => B[tk].precio <= r[k].compra ? 'ok' : 'bad');
    t.append(body);
  };

  const svgNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const n = document.createElementNS(svgNS, tag); Object.entries(at).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const pintarGrafico = (r) => {
    const b = B[tk], W = 900, H = 340, ml = 62, mr = 140, mt = 14, mb = 30;
    const hist = (MESES[tk] || []).map(([m, c]) => [+m.slice(0, 4) + (+m.slice(5) - 0.5) / 12, c]);
    const [fy, fm] = b.fecha_precio.split('-').map(Number), x0 = fy + (fm - 1 + 0.6) / 12;
    hist.push([x0, b.precio]);
    const xs0 = hist[0][0], xs1 = ANIOS[N - 1] + 1;
    const pts = (k) => [[x0, b.precio], ...r[k].filas.map((f, i) => [ANIOS[i] + 1, f.precio])];
    const all = [...hist.map((p) => p[1]), ...ESC.flatMap(([k]) => pts(k).map((p) => p[1])), r.pond.compra];
    const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.08;
    const x = (v) => ml + (v - xs0) / (xs1 - xs0) * (W - ml - mr), y = (v) => H - mb - (v - lo) / (hi - lo) * (H - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `Precio histórico y proyectado de ${tk}`, 'font-size': 11, 'font-family': 'inherit'});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#e6e9f0'})); const t = sv('text', {x: ml - 8, y: y(v) + 4, 'text-anchor': 'end', fill: '#6b7280'}); t.textContent = usd(v, 0); svg.append(t); }
    for (let a = Math.ceil(xs0); a <= xs1; a++) { const t = sv('text', {x: x(a), y: H - mb + 18, 'text-anchor': 'middle', fill: '#6b7280'}); t.textContent = 'dic ' + String(a - 1).slice(2); svg.append(t); svg.append(sv('line', {x1: x(a), x2: x(a), y1: H - mb, y2: H - mb + 4, stroke: '#9ca3af'})); }
    const lo_ = pts('pes'), hi_ = pts('opt');
    svg.append(sv('polygon', {points: [...hi_, ...lo_.slice().reverse()].map(([a, v]) => `${x(a)},${y(v)}`).join(' '), fill: '#f59e0b', 'fill-opacity': 0.16}));
    svg.append(sv('line', {x1: x(x0), x2: W - mr, y1: y(r.pond.compra), y2: y(r.pond.compra), stroke: '#c27c0e', 'stroke-dasharray': '3 3'}));
    svg.append(sv('polyline', {points: hist.map(([a, v]) => `${x(a)},${y(v)}`).join(' '), fill: 'none', stroke: '#6b7280', 'stroke-width': 2}));
    const labs = [];
    ESC.forEach(([k, n, c]) => {
      const p = pts(k);
      svg.append(sv('polyline', {points: p.map(([a, v]) => `${x(a)},${y(v)}`).join(' '), fill: 'none', stroke: c, 'stroke-width': k === 'base' ? 2.5 : 1.5, 'stroke-dasharray': k === 'base' ? '' : '5 4'}));
      labs.push({y: y(p[N][1]), t: `${n} ${usd(p[N][1], 0)}`, c});
    });
    labs.push({y: y(r.pond.compra), t: `Comprar bajo ${usd(r.pond.compra, 0)}`, c: '#c27c0e'});
    labs.sort((a, c) => a.y - c.y).forEach((l, i, a) => { if (i && l.y - a[i - 1].y < 14) l.y = a[i - 1].y + 14; const t = sv('text', {x: W - mr + 6, y: l.y + 4, fill: l.c, 'font-weight': 600}); t.textContent = l.t; svg.append(t); });
    svg.append(sv('circle', {cx: x(x0), cy: y(b.precio), r: 4, fill: '#111827'}));
    // tooltip por año, como el de TIKR
    const tip = $('es-tip'), guia = sv('line', {y1: mt, y2: H - mb, stroke: '#9ca3af', 'stroke-dasharray': '2 3', visibility: 'hidden'}); svg.append(guia);
    const xsPts = [x0, ...ANIOS.map((a) => a + 1)];
    const capa = sv('rect', {x: ml, y: mt, width: W - ml - mr, height: H - mt - mb, fill: 'transparent'}); svg.append(capa);
    const mover = (ev) => {
      const bb = svg.getBoundingClientRect(), px = (ev.clientX - bb.left) / bb.width * W;
      if (px < x(x0) - 10) { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); return; }
      let i = 0; xsPts.forEach((v, k) => { if (Math.abs(x(v) - px) < Math.abs(x(xsPts[i]) - px)) i = k; });
      guia.setAttribute('x1', x(xsPts[i])); guia.setAttribute('x2', x(xsPts[i])); guia.setAttribute('visibility', 'visible');
      tip.replaceChildren(el('b', null, i ? `dic ${ANIOS[i - 1]} (estimado)` : 'Hoy'));
      if (!i) tip.append(el('div', null, `Precio: ${usd(b.precio)}`));
      else ESC.slice().reverse().forEach(([k, n, c]) => { const f = r[k].filas[i - 1], d = el('div', null, `${n}: ${usd(f.precio, 0)} · ${pct(f.irr)} al año`); d.style.color = c; tip.append(d); });
      tip.hidden = false;
      const left = (x(xsPts[i]) / W) * bb.width; tip.style.left = Math.min(left + 12, bb.width - 190) + 'px'; tip.style.top = '10px';
    };
    capa.addEventListener('mousemove', mover); capa.addEventListener('mouseleave', () => { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); });
    $('es-chart').replaceChildren(svg, tip);
    const m0 = (MESES[tk] || [])[0];
    $('es-leg').textContent = `Gris: precio mensual real${m0 ? ' desde ' + m0[0] : ''} y punto negro hoy (${usd(b.precio)}). Líneas de color: precio objetivo de cada año según tus escenarios; la franja naranja va del pesimista al optimista. Pasa el mouse por el gráfico para ver cada año. Naranjo punteado: precio máximo de compra para ganar ${num(ret)}% al año (ponderado).`;
  };

  const pintarTabs = () => {
    $('es-esc').replaceChildren(...ESC.map(([k, n, c]) => { const bt = el('button', 'btn' + (k === esc ? '' : ' ghost'), n); bt.type = 'button';
      if (k === esc) { bt.style.background = c; bt.style.borderColor = c; } else bt.style.color = c;
      bt.addEventListener('click', () => { esc = k; pintarTabs(); pintarTabla(); }); return bt; }));
    $('es-cf-tabs').replaceChildren(...ESC.map(([k, n, c]) => { const bt = el('button', 'btn' + (k === esc ? '' : ' ghost'), n); bt.type = 'button';
      if (k === esc) { bt.style.background = c; bt.style.borderColor = c; } else bt.style.color = c;
      bt.addEventListener('click', () => { esc = k; pintarTabs(); pintarTabla(); }); return bt; }));
    $('es-prob').value = E[tk].prob[esc]; $('es-nota').value = E[tk][esc].nota || '';
  };

  const barras = (cont, items, color, fmt) => {
    const W = 320, H = 170, ml = 8, mr = 8, mt = 18, mb = 22, n = items.length, bw = (W - ml - mr) / n;
    const vals = items.map((it) => it.v), hi = Math.max(...vals, 0) * 1.12 || 1, lo = Math.min(0, ...vals);
    const y = (v) => H - mb - (v - lo) / (hi - lo) * (H - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H}`, width: '100%', 'font-size': 10, 'font-family': 'inherit', role: 'img'});
    svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(0), y2: y(0), stroke: '#d1d5db'}));
    items.forEach((it, i) => {
      const x0 = ml + i * bw + bw * 0.15, w = bw * 0.7, top = Math.min(y(it.v), y(0)), h = Math.abs(y(it.v) - y(0));
      const r = sv('rect', {x: x0, y: top, width: w, height: Math.max(h, 1), rx: 3, fill: it.e ? color : '#9ca3af', 'fill-opacity': it.e ? 0.85 : 0.7}); svg.append(r);
      const tt = sv('title', {}); tt.textContent = `${it.l}: ${fmt(it.v)}`; r.append(tt);
      const t = sv('text', {x: x0 + w / 2, y: top - 4, 'text-anchor': 'middle', fill: '#374151', 'font-weight': it.e ? 600 : 400}); t.textContent = fmt(it.v); svg.append(t);
      const l = sv('text', {x: x0 + w / 2, y: H - 6, 'text-anchor': 'middle', fill: '#6b7280'}); l.textContent = it.l; svg.append(l);
    });
    cont.replaceChildren(svg);
  };
  const pintarMini = (b, f, H) => {
    const color = ESC.find(([k]) => k === esc)[2];
    const hs = H.filter((h) => h.anio !== 'UDM');
    barras($('es-g-ventas'), [...hs.map((h) => ({l: h.anio.replace('FY', ''), v: h.ventas / 1000})), ...f.map((p) => ({l: String(p.anio) + 'E', v: p.ventas / 1000, e: 1}))], color, (v) => num(v, 0));
    barras($('es-g-bpa'), [...hs.filter((h) => h.bpa).map((h) => ({l: h.anio.replace('FY', ''), v: h.bpa})), ...f.map((p) => ({l: String(p.anio) + 'E', v: p.bpa, e: 1}))], color, (v) => num(v, 1));
    barras($('es-g-precio'), [{l: 'hoy', v: b.precio}, ...f.map((p) => ({l: String(p.anio) + 'E', v: p.precio, e: 1, irr: p.irr}))], color, (v) => num(v, 0));
    const svg = $('es-g-precio').querySelector('svg');
    f.forEach((p, i) => { const t = sv('text', {x: 8 + (i + 1) * (304 / (f.length + 1)) + 304 / (f.length + 1) / 2, y: 10, 'text-anchor': 'middle', fill: p.irr >= ret ? '#12805c' : p.irr < 0 ? '#c4314b' : '#6b7280', 'font-size': 9, 'font-weight': 600}); t.textContent = pct(p.irr, 0); svg.append(t); });
  };

  const pintarTabla = () => {
    const b = B[tk], e = E[tk][esc], f = proyectar(b, e.x, E[tk].met), H = b.historico, t = $('es-tabla'); t.replaceChildren();
    const hr = el('tr'); hr.append(el('th', null, 'Millones de US$'));
    H.forEach((h) => hr.append(el('th', 'es-h', h.anio === 'UDM' ? '12 meses' : h.anio + 'A'))); ANIOS.forEach((y) => hr.append(el('th', null, y + 'E')));
    const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    const fila = (lab, hv, pv, key, cls) => {
      const tr = el('tr', cls || ''), td0 = el('td', null, lab);
      if (key) { const bt = el('button', 'es-lin', '↘'); bt.type = 'button'; bt.title = 'Rellenar en línea recta del primer al último año';
        bt.addEventListener('click', () => { const a = e.x[key]; for (let i = 1; i < N - 1; i++) a[i] = +(a[0] + (a[N - 1] - a[0]) * i / (N - 1)).toFixed(2); guardar(); calcular(); });
        td0.append(' ', bt); }
      tr.append(td0);
      H.forEach((h, i) => tr.append(el('td', 'es-h', hv(h, i))));
      f.forEach((p, i) => {
        if (!key) { tr.append(el('td', null, pv(p, i))); return; }
        const td = el('td'), inp = el('input', 'es-in'); inp.type = 'number'; inp.step = key === 'per' ? 0.5 : 0.1; inp.value = e.x[key][i];
        inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (isFinite(v)) { e.x[key][i] = v; guardar(); calcular(); } });
        td.append(inp); tr.append(td);
      });
      body.append(tr);
    };
    const hn = (k) => (h) => h[k] == null ? '—' : num(h[k], 0);
    const yoy = (k) => (h, i) => i && H[i - 1][k] && h[k] && h.anio !== 'UDM' ? pct((h[k] / H[i - 1][k] - 1) * 100) : '';
    const bpaHoy = b.ebit_udm * (1 - e.x.imp[0] / 100) / b.acciones_mill;
    fila('Ventas', hn('ventas'), (p) => num(p.ventas, 0), null, 'es-b');
    fila(IN.crec, yoy('ventas'), null, 'crec');
    fila('Resultado operativo', hn('ebit'), (p) => num(p.ebit, 0), null, 'es-b');
    fila(IN.margen, (h) => pp(h.ebit / h.ventas * 100), null, 'margen');
    fila(IN.imp, (h) => pp(h.imp), null, 'imp');
    fila('Utilidad neta', hn('neta'), (p) => num(p.utilidad, 0), null, 'es-b');
    fila('Margen neto', (h) => pp(h.neta / h.ventas * 100), (p) => pp(p.utilidad / p.ventas * 100));
    fila('Acciones (millones)', (h) => h.acciones ? num(h.acciones, 0) : '—', (p) => num(p.acciones, 0));
    fila(IN.acc, (h, i) => i && H[i - 1].acciones && h.anio !== 'UDM' ? pct((h.acciones / H[i - 1].acciones - 1) * 100) : '', null, 'acc');
    fila('Utilidad por acción (US$)', (h) => h.bpa ? num(h.bpa, 2) : '—', (p) => num(p.bpa, 2), null, 'es-b');
    fila('Crecimiento utilidad por acción', yoy('bpa'), (p, i) => pct((p.bpa / (i ? f[i - 1].bpa : bpaHoy) - 1) * 100));
    fila('Dividendo por acción (US$)', (h) => num(h.dps || 0, 2), (p) => num(p.dps, 2));
    fila(IN.payout, (h) => pp(h.payout || 0), null, 'payout');
    fila(IN.per, (h) => h.anio === 'UDM' ? num(b.per_actual, 1) + ' hoy' : '', null, 'per');
    fila(`Precio objetivo (US$) · ${MET[E[tk].met]}`, () => '', (p) => usd(p.precio), null, 'es-y');
    fila('Dividendos acumulados (US$)', () => '', (p) => usd(p.div_acum), null, 'es-y');
    fila('Retorno total', () => '', (p) => pct(p.total), null, 'es-y');
    fila('Retorno anual', () => '', (p) => pct(p.irr), null, 'es-y');
    t.append(body);
    pintarMini(b, f, H);
    pintarCF(b, e, f);
    pintarRoic(b, e, f);
    pintarVal(b, e, f);
  };

  // ---------- Valoración por múltiplos (como la hoja del curso) ----------
  let multG = 'fcf';
  const linea = (cont, pts, opt) => {
    const W = 460, H = 230, ml = 48, mr = 74, mt = 18, mb = 26, n = pts.length, pad = 18;
    const vals = [...pts.map((p) => p.v).filter((v) => v != null && isFinite(v)), ...(opt.ref != null ? [opt.ref] : [])];
    if (!vals.length) { cont.replaceChildren(el('p', 'muted', 'Sin datos suficientes.')); return; }
    const lo = Math.min(0, ...vals), hi = Math.max(...vals) * 1.15 || 1;
    const x = (i) => ml + pad + (n > 1 ? i * (W - ml - mr - 2 * pad) / (n - 1) : (W - ml - mr) / 2 - pad), y = (v) => H - mb - (v - lo) / (hi - lo) * (H - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H}`, width: '100%', 'font-size': 10, 'font-family': 'inherit', role: 'img'});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#eef0f4'})); const t = sv('text', {x: ml - 6, y: y(v) + 3, 'text-anchor': 'end', fill: '#6b7280'}); t.textContent = opt.fmt(v); svg.append(t); }
    pts.forEach((p, i) => { const t = sv('text', {x: x(i), y: H - 8, 'text-anchor': 'middle', fill: '#6b7280'}); t.textContent = p.l; svg.append(t); });
    if (opt.ref != null) { svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(opt.ref), y2: y(opt.ref), stroke: '#f59e0b', 'stroke-width': 2, 'stroke-dasharray': '6 4'}));
      const t = sv('text', {x: W - mr + 4, y: y(opt.ref) + 4, fill: '#c27c0e', 'font-weight': 600}); t.textContent = opt.refLab; svg.append(t); }
    const ok = pts.map((p, i) => [i, p.v]).filter(([, v]) => v != null && isFinite(v));
    svg.append(sv('polyline', {points: ok.map(([i, v]) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: opt.color, 'stroke-width': 2.5}));
    ok.forEach(([i, v]) => { svg.append(sv('circle', {cx: x(i), cy: y(v), r: 3.5, fill: opt.color})); if (opt.etiq) { const t = sv('text', {x: x(i), y: y(v) - 8, 'text-anchor': 'middle', fill: '#374151', 'font-weight': 600}); t.textContent = opt.fmt(v); svg.append(t); } });
    cont.replaceChildren(svg);
  };
  const pintarVal = (b, e, f) => {
    const H = b.flujo, nom = ESC.find(([k]) => k === esc), x = e.x, ee = E[tk], met = ee.met;
    $('es-val-esc').textContent = `Escenario ${nom[1].toLowerCase()}`; $('es-val-esc').style.color = nom[2];
    $('es-val-tabs').replaceChildren(...ESC.map(([k, n, c]) => { const bt = el('button', 'btn' + (k === esc ? '' : ' ghost'), n); bt.type = 'button';
      if (k === esc) { bt.style.background = c; bt.style.borderColor = c; } else bt.style.color = c;
      bt.addEventListener('click', () => { esc = k; pintarTabs(); pintarTabla(); }); return bt; }));
    const own = (h) => h.ebitda != null && h.imp != null ? h.ebitda - h.imp - h.da : null;
    const hv = H.map((h) => { const mc = h.precio && h.acciones ? h.precio * h.acciones : null, dn = (h.deuda || 0) - (h.caja || 0);
      return {l: h.anio === 'UDM' ? '12 meses' : h.anio + 'A', precio: h.precio, mc, dn, ev: mc != null ? mc + dn : null, ebitda: h.ebitda, ebit: h.ebit, neta: h.neta, ocf: h.cfo, fcf: own(h)}; });
    const dn0 = -b.caja_neta;
    const pv = f.map((p) => { const mc = b.precio * p.acciones; return {l: p.anio + 'E', precio: b.precio, mc, dn: dn0, ev: mc + dn0, ebitda: p.ebitda, ebit: p.ebit, neta: p.utilidad, ocf: p.ocf, fcf: p.fcf}; });
    const MK = {per: 'neta', fcf: 'fcf', ocf: 'ocf', ebitda: 'ebitda', ebit: 'ebit'};
    const mult = (r2, m) => r2.ev != null && r2[MK[m]] > 0 ? r2.ev / r2[MK[m]] : null;
    const medM = (m) => mediana(hv.map((r2) => mult(r2, m)));
    // tabla 1 y 2
    const tabla = (id, filas, conMed) => {
      const t = $(id); t.replaceChildren();
      const hr = el('tr'); hr.append(el('th', null, 'Millones de US$')); hv.forEach((r2) => hr.append(el('th', 'es-h', r2.l))); pv.forEach((r2) => hr.append(el('th', null, r2.l)));
      if (conMed) hr.append(el('th', 'es-h', 'Mediana')); const th = el('thead'); th.append(hr); t.append(th);
      const body = el('tbody');
      filas.forEach(([lab, fn, fmt, cls, med]) => { const tr = el('tr', cls || ''); tr.append(el('td', null, lab));
        hv.forEach((r2) => { const v = fn(r2); tr.append(el('td', 'es-h', v == null || !isFinite(v) ? '—' : fmt(v))); });
        pv.forEach((r2) => { const v = fn(r2); tr.append(el('td', null, v == null || !isFinite(v) ? '—' : fmt(v))); });
        if (conMed) { const md = med ? mediana(hv.map(fn)) : null; tr.append(el('td', 'es-h es-med', md == null ? '' : fmt(md))); }
        body.append(tr); });
      t.append(body);
    };
    const m0 = (v) => num(v, 0), x1 = (v) => num(v, 1), x0 = (v) => num(v, 0);
    tabla('es-val1', [['Precio de la acción (US$)', (r2) => r2.precio, (v) => usd(v)], ['Market cap', (r2) => r2.mc, m0], ['Deuda neta', (r2) => r2.dn, m0],
      ['Deuda neta / EBITDA', (r2) => r2.ebitda > 0 ? r2.dn / r2.ebitda : null, x1], ['Enterprise Value (EV)', (r2) => r2.ev, m0, 'es-b'],
      ['EBITDA', (r2) => r2.ebitda, m0], ['EBIT (resultado operativo)', (r2) => r2.ebit, m0], ['Utilidad neta', (r2) => r2.neta, m0],
      ['Flujo de caja operativo (OCF)', (r2) => r2.ocf, m0], ['Flujo de caja libre (FCF)', (r2) => r2.fcf, m0]], false);
    tabla('es-val2', METS.map((m) => [MET[m], (r2) => mult(r2, m), x0, m === met ? 'es-b' : '', true]), true);
    // múltiplos objetivo
    const obj = $('es-val-obj'); obj.replaceChildren();
    const ho = el('tr'); ['Múltiplo', 'Mediana histórica', 'Hoy', `Objetivo (${nom[1].toLowerCase()})`].forEach((h) => ho.append(el('th', null, h)));
    const tho = el('thead'); tho.append(ho); obj.append(tho); const bo = el('tbody');
    METS.forEach((m) => {
      const tr = el('tr', m === met ? 'es-b' : ''), a = x[MX[m]], td = el('td'), inp = el('input', 'es-in'); inp.type = 'number'; inp.step = 0.5; inp.value = a[N - 1];
      inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (isFinite(v)) { for (let i = 0; i < N; i++) a[i] = v; guardar(); calcular(); } });
      td.append(inp); if (a.some((v) => v !== a[N - 1])) td.append(el('small', 'muted', ' varía por año'));
      const md = medM(m), hoy = mult(hv[hv.length - 1], m);
      tr.append(el('td', null, MET[m]), el('td', null, md == null ? '—' : num(md, 1) + 'x'), el('td', null, hoy == null ? '—' : num(hoy, 1) + 'x'), td); bo.append(tr);
    });
    obj.append(bo);
    $('es-val-met').value = met; $('es-val-txt').value = ee.met_txt || '';
    // precio objetivo por método y año
    const pt = $('es-val-precio'); pt.replaceChildren();
    const hp = el('tr'); hp.append(el('th', null, 'Precio objetivo (US$)')); ANIOS.forEach((y) => hp.append(el('th', null, y + 'E'))); hp.append(el('th', null, 'Retorno anual'));
    const thp = el('thead'); thp.append(hp); pt.append(thp); const bp = el('tbody');
    const cagr = (v) => { const z = (v + f[N - 1].div_acum) / b.precio; return z > 0 ? (Math.pow(z, 1 / N) - 1) * 100 : -100; };
    const filaP = (lab, fn, cls) => { const tr = el('tr', cls || ''); tr.append(el('td', null, lab)); f.forEach((p) => tr.append(el('td', null, usd(fn(p), 0))));
      const c = cagr(fn(f[N - 1])); tr.append(el('td', c >= ret ? 'ok' : c < 0 ? 'bad' : '', pct(c))); bp.append(tr); };
    METS.forEach((m) => filaP(MET[m], (p) => p.precios[m], m === met ? 'es-b es-y' : ''));
    filaP('Promedio de los cinco', (p) => METS.reduce((s2, m) => s2 + p.precios[m], 0) / METS.length, met === 'prom' ? 'es-b es-y' : 'es-i');
    const trm = el('tr', 'es-i'); trm.append(el('td', null, `Margen de seguridad (${MET[met]})`));
    f.forEach((p) => { const v = (1 - b.precio / p.precio) * 100; trm.append(el('td', v >= 0 ? 'ok' : 'bad', pp(v, 0))); }); trm.append(el('td')); bp.append(trm);
    pt.append(bp);
    // gráficos
    $('es-val-gtabs').replaceChildren(...METS.map((m) => { const bt = el('button', 'btn' + (m === multG ? '' : ' ghost'), MET[m]); bt.type = 'button';
      bt.addEventListener('click', () => { multG = m; pintarVal(b, e, f); }); return bt; }));
    $('es-val-gt').textContent = `Múltiplo histórico ${MET[multG]}`;
    const md = medM(multG);
    linea($('es-g-mult'), hv.map((r2) => ({l: r2.l.replace('A', '').replace('FY', '').replace(/^20/, "'").replace('12 meses', 'hoy'), v: mult(r2, multG)})), {color: '#2952cc', ref: md, refLab: md == null ? '' : `Mediana ${num(md, 0)}`, fmt: (v) => num(v, 0), etiq: true});
    linea($('es-g-intr'), f.map((p) => ({l: p.anio + 'E', v: p.precio})), {color: nom[2], ref: b.precio, refLab: `Hoy ${usd(b.precio, 0)}`, fmt: (v) => usd(v, 0), etiq: true});
    $('es-val-it').textContent = `Valor intrínseco (${MET[met]}) vs. precio de hoy`;
  };

  // ---------- Retornos sobre el capital invertido (solo fórmulas) ----------
  const tasaImp = (h) => h.imp != null && h.neta != null && h.neta + h.imp ? h.imp / (h.neta + h.imp) : null;
  const nopatH = (h) => tasaImp(h) == null ? null : h.ebit * (1 - tasaImp(h));
  const capInv = (h) => h.patrimonio == null ? null : h.patrimonio + (h.deuda || 0) - (h.caja || 0);
  const roicProy = (b, f) => {
    const u = b.flujo[b.flujo.length - 1], ic0 = capInv(u), s2c = ic0 > 0 ? u.ventas / ic0 : null;
    let icAnt = ic0, vAnt = u.ventas, patAnt = u.patrimonio;
    return f.map((p) => {
      const nopat = p.ebit * (1 - p.imp / 100), ic = s2c ? p.ventas / s2c : null, pat = patAnt + p.utilidad - p.dps * p.acciones;
      const o = {nopat, ic, pat, roic: ic > 0 ? nopat / ic : null, roe: pat > 0 ? p.utilidad / pat : null, reinv: ic != null && icAnt != null ? (ic - icAnt) / nopat : null, s2c};
      icAnt = ic; vAnt = p.ventas; patAnt = pat; return o;
    });
  };
  const pintarRoic = (b, e, f) => {
    const H = b.flujo, t = $('es-roic'), nom = ESC.find(([k]) => k === esc), R = roicProy(b, f);
    $('es-roic-esc').textContent = `Escenario ${nom[1].toLowerCase()}`; $('es-roic-esc').style.color = nom[2];
    t.replaceChildren();
    const hr = el('tr'); hr.append(el('th', null, 'Millones de US$'));
    H.forEach((h) => hr.append(el('th', 'es-h', h.anio === 'UDM' ? '12 meses' : h.anio + 'A'))); ANIOS.forEach((y) => hr.append(el('th', null, y + 'E')));
    hr.append(el('th', 'es-h', 'Mediana')); const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    const sec = (txt) => { const tr = el('tr', 'es-sec'), td = el('td', null, txt); td.colSpan = 2 + H.length + N; tr.append(td); body.append(tr); };
    const fila = (lab, hv, pv, fmt, cls, med) => {
      const tr = el('tr', cls || ''); tr.append(el('td', null, lab));
      H.forEach((h) => { const v = hv(h); tr.append(el('td', 'es-h', v == null || !isFinite(v) ? '—' : fmt(v))); });
      R.forEach((r2, i) => { const v = pv ? pv(r2, i) : null; tr.append(el('td', null, v == null || !isFinite(v) ? '' : fmt(v))); });
      const md = med ? mediana(H.filter((h) => h.anio !== 'UDM').map(hv)) : null;
      tr.append(el('td', 'es-h es-med', md == null ? '' : fmt(md)));
      body.append(tr);
    };
    const m0 = (v) => num(v, 0), p0 = (v) => pp(v * 100, 0), x2 = (v) => num(v, 2) + 'x';
    const roic = (h) => capInv(h) > 0 && nopatH(h) != null ? nopatH(h) / capInv(h) : null;
    const roe = (h) => h.patrimonio > 0 && h.neta != null ? h.neta / h.patrimonio : null;
    const reinv = (h) => h.capex != null && h.da != null && nopatH(h) > 0 ? (h.capex - h.da) / nopatH(h) : null;
    sec('Capital invertido');
    fila('NOPAT: resultado operativo × (1 − impuestos)', nopatH, (r2) => r2.nopat, m0, 'es-b');
    fila('Patrimonio', (h) => h.patrimonio, (r2) => r2.pat, m0);
    fila('(+) Deuda', (h) => h.deuda, null, m0);
    fila('(−) Caja e inversiones de corto plazo', (h) => h.caja == null ? null : -h.caja, null, m0);
    fila('Capital invertido', capInv, (r2) => r2.ic, m0, 'es-b');
    fila('Ventas / capital invertido', (h) => capInv(h) > 0 ? h.ventas / capInv(h) : null, (r2) => r2.s2c, x2, '', true);
    sec('Ratios de rentabilidad');
    fila('ROE (utilidad ÷ patrimonio)', roe, (r2) => r2.roe, p0, 'es-b', true);
    fila('ROIC (NOPAT ÷ capital invertido)', roic, (r2) => r2.roic, p0, 'es-b', true);
    fila('Tasa de reinversión', reinv, (r2) => r2.reinv, p0, '', true);
    t.append(body);
    const color = nom[2], hs = H.filter((h) => h.anio !== 'UDM'), lab = (h) => String(h.anio).replace('FY', '').replace(/^20/, '');
    barras($('es-g-roic'), [...hs.filter((h) => roic(h) != null).map((h) => ({l: lab(h), v: roic(h) * 100})), ...R.map((r2, i) => ({l: String(ANIOS[i]).slice(2) + 'E', v: (r2.roic || 0) * 100, e: 1}))], color, (v) => num(v, 0));
    barras($('es-g-roe'), [...hs.filter((h) => roe(h) != null).map((h) => ({l: lab(h), v: roe(h) * 100})), ...R.map((r2, i) => ({l: String(ANIOS[i]).slice(2) + 'E', v: (r2.roe || 0) * 100, e: 1}))], color, (v) => num(v, 0));
  };

  // ---------- Cash Flow (como la hoja del curso) ----------
  const mediana = (a) => { const v = a.filter((z) => z != null && isFinite(z)).sort((p, q2) => p - q2); if (!v.length) return null; const m2 = v.length >> 1; return v.length % 2 ? v[m2] : (v[m2 - 1] + v[m2]) / 2; };
  const pintarCF = (b, e, f) => {
    const H = b.flujo, t = $('es-cf'), nom = ESC.find(([k]) => k === esc);
    $('es-cf-esc').textContent = `Escenario ${nom[1].toLowerCase()}`; $('es-cf-esc').style.color = nom[2];
    t.replaceChildren();
    const hr = el('tr'); hr.append(el('th', null, 'Millones de US$'));
    H.forEach((h) => hr.append(el('th', 'es-h', h.anio === 'UDM' ? '12 meses' : h.anio + 'A'))); ANIOS.forEach((y) => hr.append(el('th', null, y + 'E')));
    hr.append(el('th', 'es-h', 'Mediana')); const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    const own = (h) => h.ebitda != null && h.imp != null ? h.ebitda - h.imp - h.da : null;
    const sec = (txt) => { const tr = el('tr', 'es-sec'), td = el('td', null, txt); td.colSpan = 2 + H.length + N; tr.append(td); body.append(tr); };
    const fila = (lab, hv, pv, key, cls, med) => {
      const tr = el('tr', cls || ''), td0 = el('td', null, lab);
      if (key) { const bt = el('button', 'es-lin', '↘'); bt.type = 'button'; bt.title = 'Rellenar en línea recta del primer al último año';
        bt.addEventListener('click', () => { const a = e.x[key]; for (let i = 1; i < N - 1; i++) a[i] = +(a[0] + (a[N - 1] - a[0]) * i / (N - 1)).toFixed(2); guardar(); calcular(); });
        td0.append(' ', bt); }
      tr.append(td0);
      const hvals = H.map((h, i) => hv(h, i));
      hvals.forEach((v) => tr.append(el('td', 'es-h', v == null ? '—' : v.txt != null ? v.txt : v)));
      f.forEach((p, i) => {
        if (!key) { tr.append(el('td', null, pv ? pv(p, i) : '')); return; }
        const td = el('td'), inp = el('input', 'es-in'); inp.type = 'number'; inp.step = key === 'pfcf' ? 0.5 : 0.1; inp.value = e.x[key][i];
        inp.addEventListener('change', () => { const v = parseFloat(inp.value); if (isFinite(v)) { e.x[key][i] = v; guardar(); calcular(); } });
        td.append(inp); tr.append(td);
      });
      const md = med ? mediana(H.filter((h) => h.anio !== 'UDM').map(med)) : null;
      tr.append(el('td', 'es-h es-med', md == null ? '' : pp(md * 100)));
      body.append(tr);
    };
    const m0 = (v) => v == null ? null : num(v, 0), rat = (a, z) => a == null || !z ? null : a / z;
    const pr = (v) => v == null || !isFinite(v) ? null : pp(v * 100);
    const yoyH = (fn) => (h, i) => i && h.anio !== 'UDM' && fn(H[i - 1]) > 0 && fn(h) != null ? pct((fn(h) / fn(H[i - 1]) - 1) * 100) : '';
    const fps = (h) => own(h) != null && h.acciones ? own(h) / h.acciones : null;
    sec('Flujo de caja libre del dueño (como en la planilla del curso)');
    fila('EBITDA (resultado operativo + depreciación)', (h) => m0(h.ebitda), (p) => num(p.ebitda, 0), null, 'es-b');
    fila('(−) Impuestos', (h) => m0(h.imp == null ? null : -h.imp), (p) => num(-p.impuestos, 0));
    fila('(−) CapEx de mantenimiento', (h) => m0(h.da == null ? null : -h.da), (p) => num(-p.capex, 0));
    fila(IN.capex, (h) => pr(rat(h.da, h.ventas)), null, 'capex', '', (h) => rat(h.da, h.ventas));
    fila('Flujo de caja libre (FCF)', (h) => m0(own(h)), (p) => num(p.fcf, 0), null, 'es-b');
    fila('Margen FCF (FCF / ventas)', (h) => pr(rat(own(h), h.ventas)), (p) => pp(p.fcf / p.ventas * 100), null, '', (h) => rat(own(h), h.ventas));
    fila('Crecimiento FCF', yoyH(own), (p, i) => { const a = i ? f[i - 1].fcf : own(H[H.length - 1]); return a > 0 ? pct((p.fcf / a - 1) * 100) : ''; });
    fila('FCF por acción (US$)', (h) => fps(h) == null ? null : num(fps(h), 2), (p) => num(p.fcfps, 2), null, 'es-b');
    fila('Crecimiento FCF por acción', yoyH(fps), (p, i) => { const a = i ? f[i - 1].fcfps : fps(H[H.length - 1]); return a > 0 ? pct((p.fcfps / a - 1) * 100) : ''; });
    fila('Conversión en caja (FCF / EBITDA)', (h) => pr(rat(own(h), h.ebitda)), (p) => pp(p.fcf / p.ebitda * 100), null, '', (h) => rat(own(h), h.ebitda));
    fila(IN.pfcf, (h) => h.anio === 'UDM' && own(h) > 0 ? num((b.precio * b.acciones_mill - b.caja_neta) / own(h), 1) + ' hoy' : '', null, 'pfcf');
    fila('Precio objetivo por EV / FCF (US$)', () => '', (p) => usd(p.precio_fcf), null, 'es-y');
    sec('Lo que la empresa realmente hizo (cifras oficiales)');
    fila('Flujo de caja operativo', (h) => m0(h.cfo), null, null, 'es-b');
    fila('Margen flujo operativo (/ ventas)', (h) => pr(rat(h.cfo, h.ventas)), null, null, '', (h) => rat(h.cfo, h.ventas));
    fila('CapEx total', (h) => m0(h.capex == null ? null : -h.capex));
    fila('CapEx total / ventas', (h) => pr(rat(h.capex, h.ventas)), null, null, '', (h) => rat(h.capex, h.ventas));
    fila('FCF oficial (flujo operativo − CapEx total)', (h) => m0(h.fcf), null, null, 'es-b');
    fila('Compensación en acciones', (h) => m0(h.sbc));
    sec('En qué usa el FCF del dueño (% del FCF)');
    const usoFcf = (fn) => (h) => { const o = own(h); return o > 0 && fn(h) != null ? fn(h) / o : null; };
    const expa = (h) => h.capex != null && h.da != null ? Math.max(h.capex - h.da, 0) : null;
    fila('CapEx de expansión (CapEx total − mantenimiento)', (h) => pr(usoFcf(expa)(h)), null, null, '', usoFcf(expa));
    fila('Recompras de acciones', (h) => pr(usoFcf((z) => z.recompras)(h)), null, null, '', usoFcf((z) => z.recompras));
    fila('Dividendos', (h) => pr(usoFcf((z) => z.div)(h)), null, null, '', usoFcf((z) => z.div));
    t.append(body);
    const color = nom[2], hs = H.filter((h) => h.anio !== 'UDM' && fps(h) != null);
    barras($('es-g-fcf'), [...hs.map((h) => ({l: String(h.anio).replace('FY', '').replace(/^20/, ''), v: own(h) / 1000})), ...f.map((p) => ({l: String(p.anio).slice(2) + 'E', v: p.fcf / 1000, e: 1}))], color, (v) => num(v, 0));
    barras($('es-g-fcfps'), [...hs.map((h) => ({l: String(h.anio).replace('FY', '').replace(/^20/, ''), v: fps(h)})), ...f.map((p) => ({l: String(p.anio).slice(2) + 'E', v: p.fcfps, e: 1}))], color, (v) => num(v, 1));
  };

  const pintarComp = () => {
    const t = $('es-comp'); t.replaceChildren();
    const hr = el('tr'); ['Empresa', 'Precio hoy', 'Precio 2031 ponderado', 'Retorno anual', `Precio máx. para ${num(ret)}%`, 'Señal'].forEach((h) => hr.append(el('th', null, h)));
    const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    T.map((x) => [x, resumen(x)]).sort((a, c) => c[1].pond.ret - a[1].pond.ret).forEach(([x, r]) => {
      const s = senal(x, r), [txt, cls] = NIV[s.nivel], tr = el('tr'), td = el('td');
      td.append(el('span', 'pill ' + cls, txt)); if (s.al.length) td.append(el('small', 'muted', ` ⚠ ${s.al.length} alerta${s.al.length > 1 ? 's' : ''}`));
      tr.append(el('td', null, `${x} · ${B[x].empresa}`), el('td', null, usd(B[x].precio)), el('td', null, usd(r.pond.precio)),
        el('td', r.pond.ret >= ret ? 'ok' : r.pond.ret < 0 ? 'bad' : '', pct(r.pond.ret)), el('td', null, usd(r.pond.compra)), td);
      body.append(tr);
    });
    t.append(body);
  };

  const calcular = () => {
    const r = resumen(tk);
    $('es-rt').textContent = `Resumen de valoración de ${B[tk].empresa} (${ANIOS[0]}–${ANIOS[N - 1]})`;
    pintarVeredicto(r); pintarResumen(r); pintarGrafico(r); pintarTabla(); pintarComp();
  };
  const todoMet = () => { $('es-met').value = E[tk].met; calcular(); };
  const todo = () => { pintarHoy(); pintarTabs(); $('es-met').value = E[tk].met; $('es-tesis').value = E[tk].tesis || ''; calcular(); };

  $('es-tk').addEventListener('change', () => { tk = $('es-tk').value; guardar(); todo(); });
  $('es-met').addEventListener('change', () => { E[tk].met = $('es-met').value; guardar(); todoMet(); });
  Object.entries(MET).forEach(([k, n]) => $('es-val-met').add(new Option(n, k)));
  $('es-val-met').addEventListener('change', () => { E[tk].met = $('es-val-met').value; guardar(); todoMet(); });
  $('es-val-txt').addEventListener('input', () => { E[tk].met_txt = $('es-val-txt').value; guardar(); });
  $('es-ret').addEventListener('input', () => { const v = parseFloat($('es-ret').value); if (isFinite(v) && v > 0) { ret = v; guardar(); calcular(); } });
  $('es-prob').addEventListener('input', () => { const v = parseFloat($('es-prob').value); if (isFinite(v) && v >= 0) { E[tk].prob[esc] = v; guardar(); calcular(); } });
  $('es-nota').addEventListener('input', () => { E[tk][esc].nota = $('es-nota').value; guardar(); });
  $('es-tesis').addEventListener('input', () => { E[tk].tesis = $('es-tesis').value; guardar(); });
  const msg = (t) => { $('es-msg').textContent = t; setTimeout(() => { $('es-msg').textContent = ''; }, 4000); };
  $('es-reset').addEventListener('click', () => { const tesis = E[tk].tesis; E[tk] = partida(tk); E[tk].tesis = tesis; guardar(); todo(); msg(`Supuestos de ${tk} restablecidos.`); });
  $('es-link').addEventListener('click', async () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify({E, ret, tk}))));
    const url = location.origin + location.pathname + '?e=' + encodeURIComponent(code) + '#estimaciones';
    try { await navigator.clipboard.writeText(url); msg('Enlace copiado: quien lo abra verá tus estimaciones.'); } catch (e) { prompt('Copia este enlace:', url); }
  });
  // ---------- Excel descargable (ExcelJS, se carga solo al usarlo) ----------
  const cargarExcelJS = () => window.ExcelJS ? Promise.resolve() : new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = 'vendor/exceljs.min.js'; sc.onload = ok; sc.onerror = mal; document.head.append(sc); });
  const excel = async () => {
    msg('Preparando el Excel…');
    try { await cargarExcelJS(); } catch (e) { msg('No se pudo cargar el generador de Excel.'); return; }
    const wb = new ExcelJS.Workbook(); wb.creator = 'Radar de acciones'; wb.created = new Date();
    const AZUL = 'FF1F3A93', CLARO = 'FFEEF2FB', NAR = 'FFFCE9D2', AMA = 'FFFFF6D6', GRIS = 'FFF3F4F6', BORDE = {style: 'thin', color: {argb: 'FFE5E7EB'}};
    const COL = {pes: 'FFC4314B', base: 'FF2952CC', opt: 'FF12805C'};
    const F = {usd: '"US$"#,##0.00', usd0: '"US$"#,##0', mill: '#,##0', pct: '0.0%', pctS: '+0.0%;-0.0%;0.0%', x: '0.0"x"', n2: '#,##0.00'};
    const borde = (c) => { c.border = {top: BORDE, bottom: BORDE, left: BORDE, right: BORDE}; };
    const titulo = (ws, txt, sub, ncol) => {
      ws.mergeCells(1, 1, 1, ncol); const t = ws.getCell(1, 1); t.value = txt; t.font = {bold: true, size: 16, color: {argb: 'FFFFFFFF'}}; t.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: AZUL}}; t.alignment = {vertical: 'middle', indent: 1}; ws.getRow(1).height = 30;
      ws.mergeCells(2, 1, 2, ncol); const s2 = ws.getCell(2, 1); s2.value = sub; s2.font = {italic: true, size: 10, color: {argb: 'FF6B7280'}}; s2.alignment = {indent: 1};
    };
    const cab = (row, vals, colores) => { vals.forEach((v, j) => { const c = row.getCell(j + 1); c.value = v; c.font = {bold: true, color: {argb: colores && colores[j] ? colores[j] : 'FF111827'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: GRIS}}; c.alignment = {horizontal: j ? 'center' : 'left', vertical: 'middle', wrapText: true}; borde(c); }); row.height = 30; };
    const seccion = (ws, r, txt, ncol) => { ws.mergeCells(r, 1, r, ncol); const c = ws.getCell(r, 1); c.value = txt; c.font = {bold: true, size: 12, color: {argb: AZUL}}; c.border = {bottom: {style: 'medium', color: {argb: AZUL}}}; ws.getRow(r).height = 22; };
    const hoyTxt = new Date().toLocaleDateString('es-CL');

    // Hoja Resumen
    const rs = wb.addWorksheet('Resumen', {views: [{showGridLines: false}]});
    rs.columns = [{width: 30}, {width: 14}, {width: 18}, {width: 14}, {width: 20}, {width: 18}, {width: 20}, {width: 44}];
    titulo(rs, 'Mis estimaciones · Radar de acciones', `Generado el ${hoyTxt} · Retorno anual buscado: ${num(ret)}% · Información educativa, no es asesoría financiera`, 8);
    cab(rs.getRow(4), ['Empresa', 'Precio hoy', `Precio ${ANIOS[N - 1]} ponderado`, 'Retorno anual', `Precio máx. de compra (${num(ret)}%)`, 'Hoy vs. ese máximo', '¿Compro hoy?', 'Alertas de la semana']);
    T.map((x) => [x, resumen(x)]).sort((a, c) => c[1].pond.ret - a[1].pond.ret).forEach(([x, r], i) => {
      const s2 = senal(x, r), row = rs.getRow(5 + i), dif = B[x].precio / r.pond.compra - 1;
      row.values = [`${x} · ${B[x].empresa}`, B[x].precio, r.pond.precio, r.pond.ret / 100, r.pond.compra, dif, NIV[s2.nivel][0], s2.al.map((a) => a.txt).join(' · ') || 'Sin alertas'];
      [2, 3, 5].forEach((k) => row.getCell(k).numFmt = F.usd); row.getCell(4).numFmt = F.pctS; row.getCell(6).numFmt = F.pctS;
      row.getCell(4).font = {bold: true, color: {argb: r.pond.ret >= ret ? 'FF12805C' : r.pond.ret < 0 ? 'FFC4314B' : 'FF111827'}};
      row.getCell(6).font = {color: {argb: dif <= 0 ? 'FF12805C' : 'FFC4314B'}};
      const sc = row.getCell(7); sc.font = {bold: true, color: {argb: ['FFC4314B', 'FFC27C0E', 'FF12805C', 'FF12805C'][s2.nivel]}}; sc.alignment = {horizontal: 'center'};
      row.getCell(8).alignment = {wrapText: true, vertical: 'top'}; row.getCell(1).font = {bold: true}; row.height = s2.al.length ? 48 : 20;
      for (let k = 1; k <= 8; k++) { borde(row.getCell(k)); if (i % 2) row.getCell(k).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFFAFAFB'}}; }
    });
    let rr = 11;
    seccion(rs, rr, 'Cómo se calcula', 8); rr++;
    ['Ventas: parten de los últimos 12 meses y crecen el % de cada año. Resultado operativo = ventas × margen. Utilidad = resultado operativo × (1 − impuestos).',
      'Precio objetivo de cada año: por utilidades = (utilidad × PER + caja neta de hoy) ÷ acciones; por Cash Flow = (FCF × P/FCF + caja neta de hoy) ÷ acciones; FCF = EBITDA − impuestos − CapEx de mantenimiento. Dividendo por acción = utilidad por acción × % que reparte.',
      'Retorno anual = lo que ganarías al año comprando hoy (precio + dividendos). Precio máximo de compra = (precio 2031 + dividendos) ÷ (1 + retorno buscado)^5.',
      '¿Compro hoy?: Comprar si el retorno ponderado llega a lo que buscas; De a poco si le faltan hasta 5 puntos; Esperar si es positivo; No comprar si es negativo. Baja un nivel con alertas de la semana.']
      .forEach((t2) => { rs.mergeCells(rr, 1, rr, 8); const c = rs.getCell(rr, 1); c.value = t2; c.alignment = {wrapText: true}; c.font = {size: 10, color: {argb: 'FF374151'}}; rs.getRow(rr).height = 28; rr++; });

    // Una hoja por empresa
    T.forEach((t) => {
      const b = B[t], e = E[t], r = resumen(t), H = b.historico, nc = 1 + H.length + N;
      const ws = wb.addWorksheet(t, {views: [{showGridLines: false, state: 'frozen', xSplit: 1}]});
      ws.columns = [{width: 34}, ...Array(nc - 1).fill({width: 13})];
      titulo(ws, `${t} · ${b.empresa}`, `Precio al cierre del ${fechaCorta(b.fecha_precio)}: US$${num(b.precio, 2)} · ${b.corte_udm || ''}`, nc);
      let f0 = 4;
      // datos de hoy
      seccion(ws, f0, 'Datos de hoy', nc); f0++;
      [['Precio de hoy', b.precio, F.usd], ['Cambio de la última semana', (b.cambio_7d_pct || 0) / 100, F.pctS], ['PER actual', b.per_actual, F.x],
        ['Ventas últimos 12 meses (US$ millones)', b.ventas_udm, F.mill], ['Margen operativo', b.margen_ebit / 100, F.pct], ['Acciones (millones)', b.acciones_mill, F.mill],
        ['Caja neta (US$ millones)', b.caja_neta, F.mill], ['Objetivo de analistas (1 año)', b.objetivo_analistas, F.usd]].forEach(([l, v, nf]) => {
        const row = ws.getRow(f0++); row.getCell(1).value = l; const c = row.getCell(2); c.value = v; c.numFmt = nf; c.font = {bold: true};
      });
      f0++;
      // resumen de valoración
      seccion(ws, f0, `Resumen de valoración ${ANIOS[0]}–${ANIOS[N - 1]}`, nc); f0++;
      cab(ws.getRow(f0), ['', 'Pesimista', 'Base', 'Optimista', 'Ponderado'], [null, COL.pes, COL.base, COL.opt, null]); f0++;
      const ks = ['pes', 'base', 'opt', 'pond'];
      [['Probabilidad', (k) => k === 'pond' ? null : e.prob[k] / 100, F.pct], [`Precio objetivo ${ANIOS[N - 1]}`, (k) => r[k].precio, F.usd], ['Dividendos acumulados', (k) => r[k].div, F.usd],
        ['Retorno total', (k) => r[k].total / 100, F.pctS], ['Retorno anual', (k) => r[k].ret / 100, F.pctS], [`Precio máximo de compra (${num(ret)}%)`, (k) => r[k].compra, F.usd]].forEach(([l, fn, nf]) => {
        const row = ws.getRow(f0++); row.getCell(1).value = l; borde(row.getCell(1));
        ks.forEach((k, j) => { const c = row.getCell(2 + j); c.value = fn(k); c.numFmt = nf; borde(c); if (k === 'pond') c.font = {bold: true}; if (l === 'Retorno anual' && c.value != null) c.font = {bold: true, color: {argb: c.value * 100 >= ret ? 'FF12805C' : c.value < 0 ? 'FFC4314B' : 'FF111827'}}; });
      });
      const s2 = senal(t, r), sv2 = ws.getRow(f0++); sv2.getCell(1).value = '¿Compro hoy?'; sv2.getCell(1).font = {bold: true};
      ws.mergeCells(sv2.number, 2, sv2.number, 5); const vc = sv2.getCell(2); vc.value = NIV[s2.nivel][0] + (s2.al.length ? ' (con alertas: ' + s2.al.map((a) => a.txt).join(' · ') + ')' : ''); vc.font = {bold: true, color: {argb: ['FFC4314B', 'FFC27C0E', 'FF12805C', 'FF12805C'][s2.nivel]}}; vc.alignment = {wrapText: true};
      f0++;
      // escenarios año a año
      ESC.forEach(([k, n]) => {
        const f = proyectar(b, e[k].x, e.met);
        seccion(ws, f0, `Escenario ${n.toLowerCase()} (probabilidad ${num(e.prob[k])}%)`, nc); ws.getCell(f0, 1).font = {bold: true, size: 12, color: {argb: COL[k]}}; f0++;
        cab(ws.getRow(f0), ['US$ millones', ...H.map((h) => h.anio === 'UDM' ? '12 meses' : h.anio + 'A'), ...ANIOS.map((y) => y + 'E')]); f0++;
        const filas = [
          ['Ventas', H.map((h) => h.ventas), f.map((p) => p.ventas), F.mill, 'b'],
          ['Crecimiento de ventas', H.map((h, i) => i && h.anio !== 'UDM' && H[i - 1].ventas ? h.ventas / H[i - 1].ventas - 1 : null), f.map((p) => p.crec / 100), F.pct, 'in'],
          ['Resultado operativo', H.map((h) => h.ebit), f.map((p) => p.ebit), F.mill, 'b'],
          ['Margen operativo', H.map((h) => h.ebit / h.ventas), f.map((p) => p.margen / 100), F.pct, 'in'],
          ['Impuestos', H.map((h) => h.imp == null ? null : h.imp / 100), f.map((p) => p.imp / 100), F.pct, 'in'],
          ['Utilidad neta', H.map((h) => h.neta), f.map((p) => p.utilidad), F.mill, 'b'],
          ['Margen neto', H.map((h) => h.neta / h.ventas), f.map((p) => p.utilidad / p.ventas), F.pct],
          ['Acciones (millones)', H.map((h) => h.acciones), f.map((p) => p.acciones), F.mill],
          ['Cambio de acciones', H.map((h, i) => i && h.anio !== 'UDM' && H[i - 1].acciones && h.acciones ? h.acciones / H[i - 1].acciones - 1 : null), f.map((p) => p.acc / 100), F.pctS, 'in'],
          ['Utilidad por acción (US$)', H.map((h) => h.bpa), f.map((p) => p.bpa), F.n2, 'b'],
          ['Dividendo por acción (US$)', H.map((h) => h.dps || 0), f.map((p) => p.dps), F.n2],
          ['Dividendos: % de la utilidad', H.map((h) => (h.payout || 0) / 100), f.map((p) => p.payout / 100), F.pct, 'in'],
          ['PER', H.map((h) => h.anio === 'UDM' ? b.per_actual : null), f.map((p) => p.per), F.x, 'in'],
          ['EBITDA', H.map((h) => h.da == null ? null : h.ebit + h.da), f.map((p) => p.ebitda), F.mill, 'b'],
          ['(−) Impuestos', H.map((h) => h.imp_usd == null ? null : -h.imp_usd), f.map((p) => -p.impuestos), F.mill],
          ['(−) CapEx de mantenimiento', H.map((h) => h.da == null ? null : -h.da), f.map((p) => -p.capex), F.mill],
          ['CapEx de mantenimiento / ventas', H.map((h) => h.da == null ? null : h.da / h.ventas), f.map((p) => p.capex_pct / 100), F.pct, 'in'],
          ['Flujo de caja libre (FCF)', H.map((h) => h.da == null || h.imp_usd == null ? null : h.ebit - h.imp_usd), f.map((p) => p.fcf), F.mill, 'b'],
          ['FCF por acción (US$)', H.map((h) => h.da == null || h.imp_usd == null || !h.acciones ? null : (h.ebit - h.imp_usd) / h.acciones), f.map((p) => p.fcfps), F.n2, 'b'],
          ['Flujo de caja operativo (OCF)', H.map((h) => h.cfo), f.map((p) => p.ocf), F.mill],
          ...METS.map((m) => [`Múltiplo objetivo ${MET[m]}`, H.map(() => null), f.map((p, i) => e[k].x[MX[m]][i]), F.x, 'in']),
          ...METS.map((m) => [`Precio por ${MET[m]}`, H.map(() => null), f.map((p) => p.precios[m]), F.usd]),
          [`Precio objetivo (US$) · ${MET[e.met]}`, H.map(() => null), f.map((p) => p.precio), F.usd, 'y'],
          ['Dividendos acumulados (US$)', H.map(() => null), f.map((p) => p.div_acum), F.usd, 'y'],
          ['Retorno total', H.map(() => null), f.map((p) => p.total / 100), F.pctS, 'y'],
          ['Retorno anual', H.map(() => null), f.map((p) => p.irr / 100), F.pctS, 'y'],
        ];
        filas.forEach(([l, hv, pv, nf, tipo]) => {
          const row = ws.getRow(f0++); const c0 = row.getCell(1); c0.value = l; borde(c0); if (tipo === 'b' || tipo === 'y') c0.font = {bold: true};
          [...hv, ...pv].forEach((v, j) => {
            const c = row.getCell(2 + j); c.value = v == null || !isFinite(v) ? null : v; c.numFmt = nf; borde(c);
            const hist = j < hv.length;
            if (hist) { c.font = {color: {argb: 'FF6B7280'}, bold: tipo === 'b'}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFF7F8FB'}}; }
            else if (tipo === 'in') { c.font = {bold: true, color: {argb: 'FF1F4FD1'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: NAR}}; }
            else if (tipo === 'y') { c.font = {bold: true}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: AMA}}; }
            else if (tipo === 'b') c.font = {bold: true};
          });
        });
        const nr = ws.getRow(f0++); nr.getCell(1).value = 'Por qué lo crees'; nr.getCell(1).font = {italic: true};
        ws.mergeCells(nr.number, 2, nr.number, nc); const ncell = nr.getCell(2); ncell.value = e[k].nota || ''; ncell.alignment = {wrapText: true}; ncell.font = {italic: true, color: {argb: 'FF374151'}}; nr.height = 30;
        f0++;
      });
      // Cash Flow histórico (todos los años con cifras oficiales)
      const FL = b.flujo, ncf = 1 + FL.length;
      seccion(ws, f0, 'Cash Flow, retornos y múltiplos, histórico (cifras oficiales, US$ millones)', Math.max(nc, ncf)); f0++;
      cab(ws.getRow(f0), ['', ...FL.map((h) => h.anio === 'UDM' ? '12 meses' : h.anio + 'A')]); f0++;
      const own = (h) => h.ebitda != null && h.imp != null ? h.ebitda - h.imp - h.da : null;
      const evH = (h) => h.precio && h.acciones ? h.precio * h.acciones + (h.deuda || 0) - (h.caja || 0) : null;
      [['EBITDA', (h) => h.ebitda, F.mill, 1], ['(−) Impuestos', (h) => h.imp == null ? null : -h.imp, F.mill], ['(−) CapEx de mantenimiento (≈ depreciación)', (h) => h.da == null ? null : -h.da, F.mill],
        ['FCF del dueño', own, F.mill, 1], ['Margen FCF', (h) => own(h) == null ? null : own(h) / h.ventas, F.pct], ['FCF por acción (US$)', (h) => own(h) == null || !h.acciones ? null : own(h) / h.acciones, F.n2],
        ['Conversión en caja (FCF / EBITDA)', (h) => own(h) == null ? null : own(h) / h.ebitda, F.pct],
        ['Flujo de caja operativo', (h) => h.cfo, F.mill, 1], ['CapEx total', (h) => h.capex == null ? null : -h.capex, F.mill], ['CapEx total / ventas', (h) => h.capex == null ? null : h.capex / h.ventas, F.pct],
        ['FCF oficial (operativo − CapEx total)', (h) => h.fcf, F.mill, 1], ['Recompras (% del FCF del dueño)', (h) => own(h) > 0 ? h.recompras / own(h) : null, F.pct], ['Dividendos (% del FCF del dueño)', (h) => own(h) > 0 ? h.div / own(h) : null, F.pct],
        ['Precio de cierre del año (US$)', (h) => h.precio, F.usd], ['Market cap', (h) => h.precio && h.acciones ? h.precio * h.acciones : null, F.mill],
        ['Enterprise Value (EV)', (h) => evH(h), F.mill, 1], ['PER ex cash (EV ÷ utilidad)', (h) => evH(h) && h.neta > 0 ? evH(h) / h.neta : null, F.x],
        ['EV / FCF', (h) => evH(h) && own(h) > 0 ? evH(h) / own(h) : null, F.x], ['EV / OCF', (h) => evH(h) && h.cfo > 0 ? evH(h) / h.cfo : null, F.x],
        ['EV / EBITDA', (h) => evH(h) && h.ebitda > 0 ? evH(h) / h.ebitda : null, F.x], ['EV / EBIT', (h) => evH(h) && h.ebit > 0 ? evH(h) / h.ebit : null, F.x],
        ['NOPAT', nopatH, F.mill, 1], ['Capital invertido (patrimonio + deuda − caja)', capInv, F.mill, 1], ['ROE', (h) => h.patrimonio > 0 ? h.neta / h.patrimonio : null, F.pct, 1],
        ['ROIC', (h) => capInv(h) > 0 && nopatH(h) != null ? nopatH(h) / capInv(h) : null, F.pct, 1], ['Tasa de reinversión ((CapEx − depreciación) ÷ NOPAT)', (h) => h.capex != null && h.da != null && nopatH(h) > 0 ? (h.capex - h.da) / nopatH(h) : null, F.pct]]
        .forEach(([l, fn, nf, bold]) => {
          const row = ws.getRow(f0++); const c0 = row.getCell(1); c0.value = l; borde(c0); if (bold) c0.font = {bold: true};
          FL.forEach((h, j) => { const c = row.getCell(2 + j); const v = fn(h); c.value = v == null || !isFinite(v) ? null : v; c.numFmt = nf; borde(c); c.font = {color: {argb: 'FF374151'}, bold: !!bold}; });
        });
      f0++;
      seccion(ws, f0, 'Mi tesis de inversión', nc); f0++;
      ws.mergeCells(f0, 1, f0 + 2, nc); const tc = ws.getCell(f0, 1); tc.value = e.tesis || '(sin escribir)'; tc.alignment = {wrapText: true, vertical: 'top'};
      ws.getCell(f0 + 4, 1).value = 'Celdas naranjas con números azules: tus supuestos. Gris: años reales (cifras oficiales). Amarillo: resultado. Información educativa, no es asesoría financiera.';
      ws.getCell(f0 + 4, 1).font = {italic: true, size: 9, color: {argb: 'FF6B7280'}};
      ws.pageSetup = {orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0};
    });
    rs.pageSetup = {orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0};
    const buf = await wb.xlsx.writeBuffer();
    const a = el('a'); a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download = `mis-estimaciones-${new Date().toISOString().slice(0, 10)}.xlsx`; document.body.append(a); a.click(); a.remove();
    msg('Excel descargado.');
  };
  $('es-csv').addEventListener('click', excel);

  todo();
  if (q) { location.hash = '#estimaciones'; guardar(); }
  // Lectura para otras pestañas (Youtubers): mis escenarios tal como están, sin cambiarlos.
  window.rxEstim = {B, ANIOS, ESC, NIV, resumen, senal, met: (t) => MET[E[t].met], x: (t, k) => E[t][k].x, prob: (t) => E[t].prob, ret: () => ret};
  window.dispatchEvent(new Event('rx-estim'));
})();
