// ---------- Mover entre empresas ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('mv-res')) return;
  let H, A;
  try { [H, A] = await Promise.all(['historial.json', 'acciones.json'].map((f) => fetch(f).then((r) => r.json()))); } catch (e) { $('mv-info').textContent = 'No se pudieron cargar los datos.'; return; }
  const T = ['META', 'GOOGL', 'MSFT', 'AMZN'].filter((t) => H.series[t]);
  const by = Object.fromEntries(A.rows.map((a) => [a.ticker, a]));
  const COL = {META: '#2952cc', GOOGL: '#12805c', MSFT: '#c27c0e', AMZN: '#8b3fc7'};
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const label = (k) => { const [y, m] = k.split('-'); return MES[+m - 1] + ' ' + y; };
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 0, maximumFractionDigits: 0});
  const num = (v, d = 1) => v.toLocaleString('es-CL', {minimumFractionDigits: d, maximumFractionDigits: d});
  const pct = (v) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + num(v) + '%';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const val = (id) => parseFloat($(id).value) || 0;
  const KEY = 'radar-mover-estado';
  let movs = [];

  // Campos de montos por empresa
  T.forEach((t) => {
    const l = el('label', null, `${t} · ${by[t].empresa}`); const i = el('input'); i.type = 'number'; i.min = '0'; i.step = '50'; i.value = '2500'; i.id = 'mv-v-' + t; l.append(i); $('mv-pos').append(l);
    $('mv-de').add(new Option(`${t} · ${by[t].empresa}`, t)); $('mv-a').add(new Option(`${t} · ${by[t].empresa}`, t));
  });
  $('mv-a').value = T[1];
  const montos = () => Object.fromEntries(T.map((t) => [t, Math.max(0, val('mv-v-' + t))]));
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { T.forEach((t) => { if (s.m && s.m[t] != null) $('mv-v-' + t).value = s.m[t]; }); movs = (s.movs || []).filter((m) => T.includes(m.de) && T.includes(m.a)); } } catch (e) {}
  const guardar = () => localStorage.setItem(KEY, JSON.stringify({m: montos(), movs}));

  // Aplica la lista de movimientos sobre unos montos; devuelve montos finales y detalle
  const aplicar = (m0, costo) => {
    const m = {...m0}, det = [];
    movs.forEach((mv) => {
      const tot = T.reduce((s, t) => s + m[t], 0);
      const want = mv.base === 'pos' ? m[mv.de] * mv.p / 100 : tot * mv.p / 100;
      const amt = Math.min(want, m[mv.de]);
      m[mv.de] -= amt; m[mv.a] += amt * (1 - costo);
      det.push({...mv, amt, corto: amt < want - 0.005});
    });
    return {m, det};
  };

  // Último mes 1M/6M: preferir datos de acciones.json
  const ch = (t, k) => by[t][k];

  const draw = () => {
    const m0 = montos(), tot0 = T.reduce((s, t) => s + m0[t], 0), costo = Math.max(0, val('mv-costo')) / 100, tc = Math.max(1, val('mv-tc'));
    $('mv-tot').textContent = tot0 > 0 ? `Total: ${usd(tot0)} USD (≈ ${usd(tot0 * tc)} CLP) · ` + T.map((t) => `${t} ${num(m0[t] / tot0 * 100, 0)}%`).join(' · ') : 'Escribe cuánto tienes en cada empresa.';
    // Vista previa del movimiento en edición
    const de = $('mv-de').value, a = $('mv-a').value, p = val('mv-p'), base = $('mv-base').value;
    const prev = aplicar(m0, costo).m, totP = T.reduce((s, t) => s + prev[t], 0);
    const amt = Math.min(base === 'pos' ? prev[de] * p / 100 : totP * p / 100, prev[de]);
    $('mv-add').disabled = de === a || !(p > 0) || amt <= 0;
    $('mv-info').textContent = de === a ? 'Elige dos empresas distintas.' : amt > 0 ? `Si lo agregas, mueve ${usd(amt)} USD (≈ ${usd(amt * tc)} CLP) de ${de} a ${a}${base === 'pos' ? `: el ${num(p, 1)}% de lo que tienes en ${de}` : `: el ${num(p, 1)}% de tu cartera`}.` : `No tienes dinero en ${de} para mover.`;
    // Lista
    const {m, det} = aplicar(m0, costo), tot = T.reduce((s, t) => s + m[t], 0);
    const lb = $('mv-lista').querySelector('tbody'); lb.replaceChildren();
    if (!det.length) { const tr = el('tr'), td = el('td', 'muted', 'Aún no agregas movimientos. Arriba ves la vista previa del que estás armando.'); td.colSpan = 4; tr.append(td); lb.append(tr); }
    det.forEach((d, i) => {
      const tr = el('tr'), x = el('button', 'x', 'Quitar'); x.type = 'button';
      x.addEventListener('click', () => { movs.splice(i, 1); guardar(); draw(); });
      const td = el('td'); td.append(x);
      tr.append(el('td', null, String(i + 1)), el('td', null, `${num(d.p, 1)}% ${d.base === 'pos' ? 'de lo que hay en ' + d.de : 'de la cartera'}: de ${d.de} a ${d.a}${d.corto ? ' (no alcanzaba, se movió todo lo que había)' : ''}`), el('td', null, `${usd(d.amt)} USD`), td);
      lb.append(tr);
    });
    // Resultado
    const rb = $('mv-res').querySelector('tbody'); rb.replaceChildren();
    T.forEach((t) => {
      const d = m[t] - m0[t], px = by[t].precio, n = Math.abs(d) / px, m1 = ch(t, 'cambio_1m_pct'), m6 = ch(t, 'cambio_6m_pct');
      const tr = el('tr'), td0 = el('td'); const dot = el('span', null, '● '); dot.style.color = COL[t]; td0.append(dot, el('span', 'tk', t));
      const orden = Math.abs(d) < 0.5 ? 'Nada' : d < 0 ? `Vender ${usd(-d)} USD (≈ ${num(n, 3)} acciones)` : `Comprar ${usd(d)} USD (≈ ${num(n, 3)} acciones)`;
      tr.append(td0, el('td', m1 >= 0 ? 'ok' : 'bad', pct(m1)), el('td', m6 >= 0 ? 'ok' : 'bad', pct(m6)),
        el('td', null, `${usd(m0[t])} · ${tot0 ? num(m0[t] / tot0 * 100, 1) : '0'}%`), el('td', null, `${usd(m[t])} · ${tot ? num(m[t] / tot * 100, 1) : '0'}%`),
        el('td', Math.abs(d) < 0.5 ? 'muted' : d > 0 ? 'ok' : 'bad', Math.abs(d) < 0.5 ? '—' : (d > 0 ? '+' : '−') + usd(Math.abs(d))), el('td', null, orden));
      rb.append(tr);
    });
    // Barras antes/después
    const bx = $('mv-barras'); bx.replaceChildren();
    [['Antes', m0, tot0], ['Después', m, tot]].forEach(([n, mm, tt]) => {
      const row = el('div', 'meter'), lab = el('div', 'ml'); lab.append(el('span', null, n), el('span', null, T.map((t) => `${t} ${tt ? num(mm[t] / tt * 100, 0) : 0}%`).join(' · ')));
      const bar = el('div', 'bar3'); T.forEach((t) => { const i = el('i'); i.style.width = (tt ? mm[t] / tt * 100 : 0) + '%'; i.style.background = COL[t]; bar.append(i); });
      row.append(lab, bar); bx.append(row);
    });
    const costoTot = det.reduce((s, d) => s + d.amt * costo, 0);
    $('mv-nota').textContent = `Precios al último cierre. El costo estimado de los movimientos es ${usd(costoTot)} USD. Las acciones son aproximadas: en Zesty puedes comprar fracciones o poner el monto en dólares.`;
    // ¿Y si lo hubieras hecho antes?
    const mes = $('mv-mes').value, bt = $('mv-bt'); bt.replaceChildren();
    if (!det.length || !tot0) { bt.append(el('p', 'warn', 'Agrega al menos un movimiento para ver cómo le habría ido.')); return; }
    const px = (t) => H.series[t].find((x) => x.mes === mes).cierre;
    // Con la misma proporción de hoy, invertida en ese mes
    const sh0 = Object.fromEntries(T.map((t) => [t, m0[t] / px(t)]));
    const sh1 = Object.fromEntries(T.map((t) => [t, m[t] / px(t)]));
    const v0 = T.reduce((s, t) => s + sh0[t] * by[t].precio, 0), v1 = T.reduce((s, t) => s + sh1[t] * by[t].precio, 0);
    const diff = v1 - v0;
    const item = (l, v, cls) => { const d = el('div', 'item'); d.append(el('div', 'l', l), el('div', 'v ' + (cls || ''), v)); return d; };
    bt.append(item(`Sin mover (desde ${label(mes)})`, `${usd(v0)} (${pct((v0 / tot0 - 1) * 100)})`, v0 >= tot0 ? 'ok' : 'bad'),
      item('Con tus movimientos', `${usd(v1)} (${pct((v1 / tot0 - 1) * 100)})`, v1 >= tot0 ? 'ok' : 'bad'),
      item('Diferencia', (diff >= 0 ? '+' : '−') + usd(Math.abs(diff)) + ' USD', diff >= 0 ? 'big ok' : 'big bad'));
    const p2 = el('p', 'warn', diff >= 0 ? `Mover habría convenido: lo que pasaste a ${[...new Set(det.map((d) => d.a))].join(' y ')} rindió más que lo que sacaste.` : `Mover no habría convenido: lo que sacaste rindió más que donde lo pusiste.`);
    bt.append(p2);
  };

  const meses = H.series[T[0]].map((r) => r.mes).filter((m) => T.every((t) => H.series[t].some((x) => x.mes === m)));
  meses.slice().reverse().forEach((m) => $('mv-mes').add(new Option(label(m), m)));
  $('mv-mes').value = meses[Math.max(0, meses.length - 6)];

  $('mv-add').addEventListener('click', () => {
    const de = $('mv-de').value, a = $('mv-a').value, p = val('mv-p');
    if (de === a || !(p > 0)) return;
    movs.push({de, a, p, base: $('mv-base').value}); guardar(); draw();
  });
  $('mv-25').addEventListener('click', () => { const tot = T.reduce((s, t) => s + Math.max(0, val('mv-v-' + t)), 0) || 10000; T.forEach((t) => { $('mv-v-' + t).value = Math.round(tot / T.length); }); guardar(); draw(); });
  $('mv-mia').addEventListener('click', () => {
    let l = []; try { l = JSON.parse(localStorage.getItem('radar-acciones-cartera')) || []; } catch (e) {}
    const m = Object.fromEntries(T.map((t) => [t, 0])); l.forEach((x) => { if (m[x.ticker] != null) m[x.ticker] += x.n * (x.actual || by[x.ticker].precio); });
    if (!T.some((t) => m[t] > 0)) { $('mv-info').textContent = 'En Mi cartera no hay posiciones de estas cuatro empresas todavía.'; return; }
    T.forEach((t) => { $('mv-v-' + t).value = Math.round(m[t]); }); guardar(); draw();
  });
  T.forEach((t) => $('mv-v-' + t).addEventListener('input', () => { guardar(); draw(); }));
  ['mv-p', 'mv-costo', 'mv-tc'].forEach((id) => $(id).addEventListener('input', draw));
  ['mv-de', 'mv-a', 'mv-base', 'mv-mes'].forEach((id) => $(id).addEventListener('change', draw));
  draw();
})();
