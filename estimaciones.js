// ---------- Panel de estimaciones ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('es-sup')) return;
  let D;
  try { D = await fetch('estimaciones.json').then((r) => r.json()); } catch (e) { $('es-hoy').textContent = 'No se pudieron cargar los datos.'; return; }
  const B = D.base, S0 = D.supuestos, ANIOS = S0.anios, N = ANIOS.length;
  const T = Object.keys(B);
  const ESC = [['pes', 'Pesimista', '#c4314b'], ['base', 'Base', '#2952cc'], ['opt', 'Optimista', '#12805c']];
  const CAMPOS = [
    ['crec_ini', 'Crecimiento de ventas en 2027 (%)', 0.5],
    ['crec_fin', 'Crecimiento de ventas en 2031 (%)', 0.5],
    ['margen', 'Margen neto en 2031 (%)', 0.5],
    ['acciones', 'Cambio anual de acciones (%)', 0.5],
    ['per', 'PER en 2031 (veces la utilidad)', 1],
  ];
  const KEY = 'radar-estimaciones';
  const num = (v, d = 0) => v.toLocaleString('es-CL', {minimumFractionDigits: d, maximumFractionDigits: d});
  const usd = (v, d = 2) => (v < 0 ? '-$' : '$') + num(Math.abs(v), d);
  const pct = (v, d = 1) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + num(v, d) + '%';
  const mm = (v) => 'US$' + num(v / 1000, 0) + ' mil M';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const copia = (o) => JSON.parse(JSON.stringify(o));

  // Estado: supuestos por empresa (+ prob y retorno). Prioridad: enlace compartido > guardado > partida.
  const partida = () => Object.fromEntries(T.map((t) => [t, {prob: copia(S0.prob), ...copia(S0.empresas[t])}]));
  let E = partida(), ret = S0.retorno_objetivo, tk = T[0];
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { T.forEach((t) => { if (s.E && s.E[t]) E[t] = {...E[t], ...s.E[t]}; }); ret = s.ret || ret; tk = T.includes(s.tk) ? s.tk : tk; } } catch (e) {}
  const q = new URLSearchParams(location.search).get('e');
  if (q) { try { const s = JSON.parse(decodeURIComponent(escape(atob(q)))); T.forEach((t) => { if (s.E && s.E[t]) E[t] = {...E[t], ...s.E[t]}; }); ret = s.ret || ret; tk = T.includes(s.tk) ? s.tk : tk; } catch (e) {} }
  const guardar = () => localStorage.setItem(KEY, JSON.stringify({E, ret, tk}));

  // Misma cuenta que build/estimaciones.py
  const proyectar = (b, s) => {
    let v = b.ventas_udm, a = b.acciones_mill; const m0 = b.margen_neto_normal, out = [];
    ANIOS.forEach((y, i) => {
      const g = s.crec_ini + (s.crec_fin - s.crec_ini) * (i / (N - 1));
      const mg = m0 + (s.margen - m0) * ((i + 1) / N);
      v *= 1 + g / 100; a *= 1 + s.acciones / 100;
      const u = v * mg / 100;
      out.push({anio: y, crec: g, ventas: v, margen: mg, utilidad: u, acciones: a, bpa: u / a, precio: (u * s.per + b.caja_neta) / a});
    });
    return out;
  };
  const resumen = (t) => {
    const b = B[t], e = E[t], r = {};
    ESC.forEach(([k]) => { const p = proyectar(b, e[k]); r[k] = {filas: p, precio: p[N - 1].precio}; });
    const w = ESC.reduce((s, [k]) => s + (+e.prob[k] || 0), 0) || 1;
    r.pond = {precio: ESC.reduce((s, [k]) => s + r[k].precio * (+e.prob[k] || 0), 0) / w};
    [...ESC.map(([k]) => k), 'pond'].forEach((k) => {
      const p = r[k].precio;
      r[k].ret = p > 0 ? (Math.pow(p / b.precio, 1 / N) - 1) * 100 : -100;
      r[k].compra = p / Math.pow(1 + ret / 100, N);
    });
    return r;
  };

  // Selector
  T.forEach((t) => $('es-tk').add(new Option(`${t} · ${B[t].empresa}`, t)));
  $('es-tk').value = tk; $('es-ret').value = ret;

  const pintarHoy = () => {
    const b = B[tk], f = b.fecha_precio.split('-');
    const it = (l, v, s) => { const d = el('div', 'item'); d.append(el('span', 'l', l), el('span', 'v', v)); if (s) d.append(el('small', 'muted', s)); return d; };
    $('es-hoy').replaceChildren(
      it('Precio de hoy', usd(b.precio), `cierre ${f[2]}-${f[1]}-${f[0]}`),
      it('PER actual', num(b.per_actual, 1) + 'x', 'precio ÷ utilidad por acción'),
      it('Ventas últimos 12 meses', mm(b.ventas_udm), `crecieron ${pct(b.crec_ultimo_anio)} en ${b.ultimo_anio}` + (b.crec_3a != null ? `, ${pct(b.crec_3a)} al año en 3 años` : '')),
      it('Margen neto normal', num(b.margen_neto_normal, 1) + '%', `real últimos 12 meses: ${num(b.margen_neto_udm, 1)}%`),
      it('Acciones', num(b.acciones_mill, 0) + ' M', b.caja_neta >= 0 ? `caja neta ${mm(b.caja_neta)}` : `deuda neta ${mm(-b.caja_neta)}`),
      it('Objetivo analistas (1 año)', usd(b.objetivo_analistas), 'mediana de Wall Street'),
    );
    $('es-origen').textContent = (S0.empresas[tk].origen || '') + ' ' + (b.corte_udm || '');
  };

  const pintarSup = () => {
    const e = E[tk], tb = $('es-sup'); tb.replaceChildren();
    const hr = el('tr'); hr.append(el('th', null, ''));
    ESC.forEach(([, n, c]) => { const th = el('th', null, n); th.style.color = c; hr.append(th); });
    const th = el('thead'); th.append(hr); tb.append(th);
    const body = el('tbody');
    const fila = (lab, get, set, step, ancho) => {
      const tr = el('tr'); tr.append(el('td', null, lab));
      ESC.forEach(([k]) => {
        const td = el('td'), i = el('input'); i.type = 'number'; i.step = step; i.value = get(k); i.style.width = ancho || '6.5em';
        i.addEventListener('input', () => { const v = parseFloat(i.value); if (isFinite(v)) { set(k, v); guardar(); calcular(); } });
        td.append(i); tr.append(td);
      });
      body.append(tr);
    };
    fila('Probabilidad (%)', (k) => e.prob[k], (k, v) => { e.prob[k] = v; }, 5);
    CAMPOS.forEach(([c, lab, st]) => fila(lab, (k) => e[k][c], (k, v) => { e[k][c] = v; }, st));
    const tr = el('tr'); tr.append(el('td', null, 'Por qué lo crees'));
    ESC.forEach(([k]) => { const td = el('td'), a = el('textarea'); a.rows = 3; a.value = e[k].nota || ''; a.style.width = '100%'; a.style.minWidth = '12em';
      a.addEventListener('input', () => { e[k].nota = a.value; guardar(); }); td.append(a); tr.append(td); });
    body.append(tr); tb.append(body);
  };

  const svgNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, at) => { const n = document.createElementNS(svgNS, tag); Object.entries(at).forEach(([k, v]) => n.setAttribute(k, v)); return n; };
  const pintarGrafico = (r) => {
    const b = B[tk], W = 700, H = 300, ml = 64, mr = 128, mt = 14, mb = 34;
    const xs = ['hoy', ...ANIOS];
    const series = ESC.map(([k, n, c]) => ({k, n, c, v: [b.precio, ...r[k].filas.map((f) => f.precio)]}));
    const all = series.flatMap((s) => s.v).concat([b.precio, r.pond.precio]);
    const lo = Math.min(0, ...all), hi = Math.max(...all) * 1.08;
    const x = (i) => ml + i * (W - ml - mr) / (xs.length - 1), y = (v) => H - mb - (v - lo) / (hi - lo) * (H - mt - mb);
    const svg = sv('svg', {viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `Precio implícito por escenario de ${tk}`, 'font-size': 11, 'font-family': 'inherit'});
    for (let k = 0; k <= 4; k++) { const v = lo + (hi - lo) * k / 4; svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(v), y2: y(v), stroke: '#e6e9f0'})); const t = sv('text', {x: ml - 8, y: y(v) + 4, 'text-anchor': 'end', fill: '#6b7280'}); t.textContent = usd(v, 0); svg.append(t); }
    xs.forEach((l, i) => { const t = sv('text', {x: x(i), y: H - mb + 18, 'text-anchor': 'middle', fill: '#6b7280'}); t.textContent = l; svg.append(t); });
    svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(b.precio), y2: y(b.precio), stroke: '#9ca3af', 'stroke-dasharray': '4 4'}));
    const comp = r.pond.compra;
    svg.append(sv('line', {x1: ml, x2: W - mr, y1: y(comp), y2: y(comp), stroke: '#c27c0e', 'stroke-dasharray': '2 3'}));
    const labs = [];
    series.forEach((s) => {
      svg.append(sv('polyline', {points: s.v.map((v, i) => `${x(i)},${y(v)}`).join(' '), fill: 'none', stroke: s.c, 'stroke-width': 2.5}));
      labs.push({y: y(s.v[s.v.length - 1]), t: `${s.n} ${usd(s.v[s.v.length - 1], 0)}`, c: s.c});
    });
    labs.sort((a, b2) => a.y - b2.y).forEach((l, i, a) => { if (i && l.y - a[i - 1].y < 14) l.y = a[i - 1].y + 14; const t = sv('text', {x: W - mr + 6, y: l.y + 4, fill: l.c, 'font-weight': 600}); t.textContent = l.t; svg.append(t); });
    $('es-chart').replaceChildren(svg);
    $('es-leg').textContent = `Líneas: precio que tendría ${tk} cada año con el PER de cada escenario. Gris punteado: precio de hoy (${usd(b.precio)}). Naranjo punteado: precio máximo de compra para ganar ${num(ret)}% al año con el escenario ponderado (${usd(comp)}).`;
  };

  const pintarTabla = (r) => {
    const k = $('es-ver').value, f = r[k].filas, t = $('es-tabla'); t.replaceChildren();
    const hr = el('tr'); hr.append(el('th', null, '')); ANIOS.forEach((y) => hr.append(el('th', null, y)));
    const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    [['Crecimiento de ventas', (x) => pct(x.crec)], ['Ventas', (x) => mm(x.ventas)], ['Margen neto', (x) => num(x.margen, 1) + '%'], ['Utilidad neta', (x) => mm(x.utilidad)],
      ['Acciones (millones)', (x) => num(x.acciones, 0)], ['Utilidad por acción', (x) => usd(x.bpa)], ['Precio con ese PER', (x) => usd(x.precio)]]
      .forEach(([l, fn]) => { const tr = el('tr'); tr.append(el('td', null, l)); f.forEach((x) => tr.append(el('td', null, fn(x)))); body.append(tr); });
    t.append(body);
  };

  const pintarComp = () => {
    const t = $('es-comp'); t.replaceChildren();
    const hr = el('tr'); ['Empresa', 'Precio hoy', 'Precio 2031 ponderado', 'Retorno anual', `Precio máx. para ${num(ret)}%`, 'Hoy vs. ese máximo'].forEach((h) => hr.append(el('th', null, h)));
    const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    T.map((x) => [x, resumen(x)]).sort((a, b) => b[1].pond.ret - a[1].pond.ret).forEach(([x, r]) => {
      const tr = el('tr'), d = B[x].precio / r.pond.compra - 1;
      tr.append(el('td', null, `${x} · ${B[x].empresa}`), el('td', null, usd(B[x].precio)), el('td', null, usd(r.pond.precio)),
        el('td', r.pond.ret >= ret ? 'ok' : r.pond.ret < 0 ? 'bad' : '', pct(r.pond.ret)), el('td', null, usd(r.pond.compra)),
        el('td', d <= 0 ? 'ok' : 'bad', d <= 0 ? `${num(-d * 100, 0)}% más barata` : `${num(d * 100, 0)}% más cara`));
      body.append(tr);
    });
    t.append(body);
  };

  const calcular = () => {
    const r = resumen(tk), b = B[tk];
    $('es-rt').textContent = `Resultado para ${B[tk].empresa} en 2031`;
    const box = (l, k, c) => { const d = el('div', 'item'); d.append(el('span', 'l', l)); const v = el('span', 'v big', usd(r[k].precio)); if (c) v.style.color = c; d.append(v);
      d.append(el('small', r[k].ret >= ret ? 'ok' : r[k].ret < 0 ? 'bad' : 'muted', `${pct(r[k].ret)} al año · comprar bajo ${usd(r[k].compra)}`)); return d; };
    const dif = b.precio / r.pond.compra - 1;
    const v = el('p', 'warn');
    v.textContent = `Con tus probabilidades, ${tk} valdría ${usd(r.pond.precio)} en 2031: ${pct(r.pond.ret)} al año comprando hoy a ${usd(b.precio)}. ` +
      (dif <= 0 ? `Está ${num(-dif * 100, 0)}% bajo tu precio máximo de compra (${usd(r.pond.compra)}) para ganar ${num(ret)}% al año.` :
        `Para ganar ${num(ret)}% al año tendrías que comprarla bajo ${usd(r.pond.compra)} (hoy está ${num(dif * 100, 0)}% más cara).`);
    $('es-res').replaceChildren(...ESC.map(([k, n, c]) => box(n, k, c)), box('Ponderado', 'pond'), v);
    pintarGrafico(r); pintarTabla(r); pintarComp();
  };

  $('es-tk').addEventListener('change', () => { tk = $('es-tk').value; guardar(); pintarHoy(); pintarSup(); calcular(); });
  $('es-ret').addEventListener('input', () => { const v = parseFloat($('es-ret').value); if (isFinite(v) && v > 0) { ret = v; guardar(); calcular(); } });
  $('es-ver').addEventListener('change', calcular);
  const msg = (t) => { $('es-msg').textContent = t; setTimeout(() => { $('es-msg').textContent = ''; }, 4000); };
  $('es-reset').addEventListener('click', () => { E[tk] = partida()[tk]; guardar(); pintarSup(); calcular(); msg(`Supuestos de ${tk} restablecidos.`); });
  $('es-link').addEventListener('click', async () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify({E, ret, tk}))));
    const url = location.origin + location.pathname + '?e=' + encodeURIComponent(code) + '#estimaciones';
    try { await navigator.clipboard.writeText(url); msg('Enlace copiado: quien lo abra verá tus estimaciones.'); } catch (e) { prompt('Copia este enlace:', url); }
  });
  $('es-csv').addEventListener('click', () => {
    const rows = [['ticker', 'escenario', 'prob', ...CAMPOS.map(([c]) => c), 'precio_2031', 'retorno_anual_pct', 'precio_max_compra', 'nota']];
    T.forEach((t) => { const r = resumen(t); ESC.forEach(([k, n]) => rows.push([t, n, E[t].prob[k], ...CAMPOS.map(([c]) => E[t][k][c]), r[k].precio.toFixed(2), r[k].ret.toFixed(1), r[k].compra.toFixed(2), E[t][k].nota || ''])); });
    const csv = rows.map((r) => r.map((v) => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\n');
    const a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type: 'text/csv'})); a.download = 'mis-estimaciones.csv'; a.click();
  });

  pintarHoy(); pintarSup(); calcular();
  if (q) { location.hash = '#estimaciones'; guardar(); }
})();
