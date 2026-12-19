(async () => {
  const $ = (id) => document.getElementById(id);
  const usd = (v) => '$' + v.toLocaleString('es-CL', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const pct = (v) => (v > 0 ? '+' : '') + v.toLocaleString('es-CL', {maximumFractionDigits: 1}) + '%';
  let rows = [];
  try { rows = (await (await fetch('acciones.json')).json()).rows; } catch (e) { $('c-res').textContent = 'No se pudieron cargar los datos.'; return; }
  rows.forEach((a) => {
    const t = a.compra + a.mantener + a.venta;
    const de = Math.min(((a.mantener + a.venta) / t) / 0.5, 1) * 100;
    const mv = a.cambio_6m_pct == null ? null : Math.min(Math.abs(a.cambio_6m_pct) / 50, 1) * 100;
    a.rk = Math.round(mv == null ? de : 0.5 * mv + 0.5 * de);
    a.stopSug = Math.round((6 + a.rk * 0.12) * 2) / 2;   // 6% a 18% según riesgo
    a.topeSug = Math.round(15 - a.rk * 0.1);              // 15% a 5% según riesgo
  });
  const by = Object.fromEntries(rows.map((a) => [a.ticker, a]));
  ['c-tk', 'v-tk', 'p-tk'].forEach((id) => rows.forEach((a) => $(id).add(new Option(`${a.ticker} · ${a.empresa}`, a.ticker))));
  const num = (id) => parseFloat($(id).value) || 0;
  const ac = (v) => (v === 1 ? 'acción' : 'acciones');
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const item = (label, value, cls) => { const d = el('div', 'item'); d.append(el('div', 'l', label), el('div', 'v ' + (cls || ''), value)); return d; };

  // ---------- Compra ----------
  const fillBuy = () => {
    const a = by[$('c-tk').value];
    $('c-precio').value = a.precio; $('c-stop').value = a.stopSug; $('c-obj').value = a.objetivo_mediano; $('c-tope').value = a.topeSug;
    $('c-sug').textContent = `${a.empresa} tiene índice de riesgo ${a.rk}: se sugiere stop-loss de ${a.stopSug}% y no más de ${a.topeSug}% del capital en esta acción. Puedes cambiar cualquier valor.`;
  };
  let lastBuy = null;
  const calcBuy = () => {
    const clp = $('c-mon').value === 'CLP';
    document.querySelectorAll('.tools .clp').forEach((l) => { l.style.display = clp ? '' : 'none'; });
    const tcEf = num('c-tc') + num('c-spread');
    const capIn = num('c-cap'), cap = clp ? (tcEf > 0 ? capIn / tcEf : 0) : capIn;
    const r = num('c-riesgo') / 100, p = num('c-precio'), s = num('c-stop') / 100, obj = num('c-obj'), tope = num('c-tope') / 100;
    const com = num('c-com'), cp = num('c-compct') / 100, frac = $('c-frac').checked;
    const out = $('c-res'); out.replaceChildren(); $('c-tramos').replaceChildren(); $('c-plan').replaceChildren();
    if (!(cap > 0 && p > 0 && s > 0)) { out.append(el('p', 'warn', 'Completa capital, precio y stop-loss.')); return; }
    const stopP = p * (1 - s), riesgoUsd = cap * r;
    const perdidaPorAccion = (p - stopP) + p * cp + stopP * cp;   // caída + comisión de compra y de venta
    const redondear = (v) => frac ? Math.floor(v * 10000) / 10000 : Math.floor(v);
    const nRiesgo = redondear(Math.max(riesgoUsd - 2 * com, 0) / perdidaPorAccion);
    const nTope = redondear(cap * tope / (p * (1 + cp)));
    const n = Math.max(Math.min(nRiesgo, nTope), 0);
    const limit = nTope < nRiesgo ? 'el tope por posición' : 'tu riesgo máximo';
    const monto = n * p, comCompra = monto * cp + com;
    const perdida = n * perdidaPorAccion + 2 * com;
    const gan = n * (obj - p) - monto * cp - n * obj * cp - 2 * com;
    const rr = perdida > 0 ? gan / perdida : 0;
    const nTxt = frac ? n.toLocaleString('es-CL', {maximumFractionDigits: 4}) : String(n);
    const clpTxt = (usdv) => clp ? ` (≈ $${Math.round(usdv * tcEf).toLocaleString('es-CL')} CLP)` : '';
    out.append(
      item('Acciones a comprar', nTxt, 'big'),
      item('Inversión', usd(monto) + clpTxt(monto)),
      item('% del capital', (monto / cap * 100).toLocaleString('es-CL', {maximumFractionDigits: 1}) + '%'),
      item('Comisión de compra', usd(comCompra)),
      item('Precio stop-loss', usd(stopP)),
      item('Pérdida si toca el stop', usd(perdida) + clpTxt(perdida), 'bad'),
      item('Ganancia neta si llega al objetivo', usd(gan) + clpTxt(gan), gan >= 0 ? 'ok' : 'bad'),
      item('Relación ganancia / riesgo', rr.toLocaleString('es-CL', {maximumFractionDigits: 1}) + ' a 1', rr >= 2 ? 'ok' : rr >= 1 ? 'mid' : 'bad')
    );
    const notes = [`La cantidad la limita ${limit}.`];
    if (clp) notes.push(`Tu capital equivale a ${usd(cap)} con un dólar efectivo de $${tcEf.toLocaleString('es-CL')} CLP (tipo de cambio + spread); el spread te cuesta ≈ $${Math.round(monto * num('c-spread')).toLocaleString('es-CL')} CLP en esta compra.`);
    if (rr < 2) notes.push('Ganas menos de 2 veces lo que arriesgas: muchos inversionistas esperan un mejor precio de entrada antes de comprar.');
    if (n === 0) notes.push(frac ? 'Con estos valores no alcanza para comprar: sube el capital o el riesgo.' : 'No alcanza para una acción entera: activa "Permitir fracciones" o sube el capital o el riesgo.');
    out.append(el('p', 'warn', notes.join(' ')));
    if (n > 0) {
      const tk = $('c-tk').value, mitad = frac ? Math.floor(n / 2 * 10000) / 10000 : Math.ceil(n / 2), resto = Math.round((n - mitad) * 10000) / 10000;
      const f = (v) => frac ? v.toLocaleString('es-CL', {maximumFractionDigits: 4}) : String(v);
      const plan = $('c-plan'); plan.append(el('h3', null, `Plan de órdenes sugerido para ${tk}`));
      const ol = el('ol');
      ol.append(
        el('li', null, `Orden límite de compra: ${f(n)} ${ac(n)} a ${usd(p)} o menos.`),
        el('li', null, `Stop-loss (orden stop): vender ${f(n)} ${ac(n)} si el precio baja a ${usd(stopP)}.`),
        el('li', null, `Toma de ganancia (orden límite de venta): vender ${f(mitad)} ${ac(mitad)} a ${usd(obj)}.`),
        el('li', null, `Trailing stop para el resto (${f(resto)} ${ac(resto)}): ${num('c-stop').toLocaleString('es-CL')}% bajo el precio más alto, una vez que se ejecute la toma de ganancia.`)
      );
      plan.append(ol, el('p', 'warn', 'Si tu app tiene órdenes bracket (OTO u OTOCO), puedes dejar la compra, el stop-loss y la toma de ganancia en una sola orden: al ejecutarse una salida, la otra se cancela.'));
    }
    if (!frac && n >= 3) {
      const t1 = Math.ceil(n / 3), t2 = Math.ceil((n - t1) / 2), t3 = n - t1 - t2;
      const tr = $('c-tramos'); tr.append(el('h3', null, 'Compra escalonada (opcional)'));
      const ul = el('ul');
      ul.append(el('li', null, `Hoy: ${t1} ${ac(t1)} a ~${usd(p)}`),
        el('li', null, `Si baja 5%: ${t2} ${ac(t2)} a ~${usd(p * 0.95)}`),
        el('li', null, `Si baja 10% o confirma tendencia al alza: ${t3} ${ac(t3)}`));
      tr.append(ul, el('p', 'warn', 'Dividir la compra reduce el riesgo de entrar todo en un mal momento. Mantén el mismo stop-loss para el total.'));
    }
    lastBuy = {ticker: $('c-tk').value, n, costo: p};
  };
  $('c-tk').addEventListener('change', () => { fillBuy(); calcBuy(); });
  document.querySelectorAll('.tools .grid input, .tools .grid select').forEach((i) => i.addEventListener(i.type === 'checkbox' || i.tagName === 'SELECT' ? 'change' : 'input', () => { calcBuy(); calcSell(); }));

  // ---------- Venta ----------
  const sellAdvice = (n, costo, p, s, obj, cap, tope) => {
    const g = (p / costo - 1);
    const stopP = costo * (1 - s);
    let vender = 0, motivo = 'Mantener: la acción está entre tu stop-loss y tu objetivo.', nuevoStop = stopP, cls = 'ok';
    if (p <= stopP) { vender = n; motivo = 'Vender todo: el precio tocó tu stop-loss. Cortar la pérdida a tiempo evita que crezca.'; cls = 'bad'; }
    else if (obj > 0 && p >= obj) { vender = Math.ceil(n / 2); motivo = 'Vender la mitad: llegó al precio objetivo. Asegura ganancia y deja correr el resto.'; nuevoStop = p * 0.92; cls = 'mid'; }
    else if (g >= 2 * s) { vender = Math.ceil(n / 3); motivo = `Vender un tercio: ya ganas ${pct(g * 100)}, el doble de lo que arriesgabas. Sube el stop a tu precio de compra para no perder.`; nuevoStop = costo; cls = 'mid'; }
    else if (g >= s) { nuevoStop = costo; motivo = 'Mantener y subir el stop-loss a tu precio de compra: ya ganas más de lo que arriesgabas.'; }
    let reb = 0;
    if (cap > 0 && tope > 0 && (n - vender) * p > cap * tope) { reb = Math.ceil(((n - vender) * p - cap * tope) / p); }
    return {vender: Math.min(n, vender + reb), reb, motivo, nuevoStop, cls, g};
  };
  const fillSell = () => {
    const a = by[$('v-tk').value];
    $('v-costo').value = a.precio; $('v-precio').value = a.precio; $('v-stop').value = a.stopSug; $('v-obj').value = a.objetivo_mediano; $('v-tope').value = a.topeSug;
  };
  const calcSell = () => {
    const n = Math.floor(num('v-n')), c = num('v-costo'), p = num('v-precio'), s = num('v-stop') / 100;
    const out = $('v-res'); out.replaceChildren();
    if (!(n > 0 && c > 0 && p > 0 && s > 0)) { out.append(el('p', 'warn', 'Completa acciones, precio de compra, precio actual y stop-loss.')); return; }
    const r = sellAdvice(n, c, p, s, num('v-obj'), num('v-cap'), num('v-tope') / 100);
    out.append(
      item('Acciones a vender', String(r.vender), 'big ' + r.cls),
      item('Monto de la venta', usd(r.vender * p)),
      item('Resultado actual', pct(r.g * 100) + ` (${usd(n * (p - c))})`, r.g >= 0 ? 'ok' : 'bad'),
      item('Nuevo stop-loss sugerido', usd(r.nuevoStop))
    );
    const msg = [r.motivo];
    if (r.reb > 0) msg.push(`Además vende ${r.reb} acciones para rebalancear: la posición supera tu tope por acción.`);
    out.append(el('p', 'warn', msg.join(' ')));
  };
  $('v-tk').addEventListener('change', () => { fillSell(); calcSell(); });

  // ---------- Cartera ----------
  const KEY = 'radar-acciones-cartera';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = (l) => localStorage.setItem(KEY, JSON.stringify(l));
  const drawPort = window.rxDrawPort = () => {
    const l = load(), tb = document.querySelector('#p-tabla tbody'); tb.replaceChildren();
    const total = l.reduce((s, x) => s + x.n * (x.actual || by[x.ticker].precio), 0);
    const capUsd = $('c-mon').value === 'CLP' ? num('c-cap') / Math.max(num('c-tc') + num('c-spread'), 1) : num('c-cap');
    const cap = Math.max(total, capUsd);
    l.forEach((x, i) => {
      const a = by[x.ticker], p = x.actual || a.precio, v = x.n * p, g = p / x.costo - 1;
      const r = sellAdvice(x.n, x.costo, p, a.stopSug / 100, a.objetivo_mediano, cap, a.topeSug / 100);
      const tr = el('tr');
      const sug = r.vender > 0 ? `Vender ${r.vender}` : 'Mantener';
      [x.ticker, String(x.n), usd(x.costo), usd(p), usd(v)].forEach((t) => tr.append(el('td', null, t)));
      tr.append(el('td', g >= 0 ? 'ok' : 'bad', pct(g * 100)), el('td', null, total ? (v / total * 100).toFixed(1) + '%' : '—'));
      const td = el('td', r.vender > 0 ? r.cls : '', sug); td.title = r.motivo; tr.append(td);
      const b = el('button', 'x', 'Quitar'); b.type = 'button'; b.addEventListener('click', () => { const m = load(); m.splice(i, 1); save(m); drawPort(); });
      const tdb = el('td'); tdb.append(b); tr.append(tdb);
      tb.append(tr);
    });
    const divs = window.rxDividendos || {}; const divAnual = l.reduce((s, x) => s + x.n * ((divs[x.ticker] || {}).trimestral || 0) * 4, 0);
    $('p-total').textContent = l.length ? `Valor total: ${usd(total)}. Dividendos estimados: ${usd(divAnual)} al año (${usd(divAnual / 4)} por trimestre).`+`  La sugerencia usa el stop-loss y el tope según el riesgo de cada acción, sobre un capital de ${usd(cap)}.` : 'Aún no tienes posiciones. Agrega una arriba o desde la calculadora de compra.';
  };
  $('p-add').addEventListener('click', () => {
    const n = Math.floor(num('p-n')), c = num('p-costo');
    if (!(n > 0 && c > 0)) return;
    const l = load(); l.push({ticker: $('p-tk').value, n, costo: c, actual: num('p-actual') || null}); save(l); drawPort();
  });
  $('p-tk').addEventListener('change', () => { $('p-costo').value = by[$('p-tk').value].precio; });
  $('c-add').addEventListener('click', () => { if (lastBuy && lastBuy.n > 0) { const l = load(); l.push(lastBuy); save(l); drawPort(); location.hash = '#cartera'; } });
  $('c-cap').addEventListener('input', drawPort);
  $('p-alertas').addEventListener('click', () => {
    const pos = {};
    load().forEach((x) => { const p = pos[x.ticker] || (pos[x.ticker] = {acciones: 0, costo: 0}); p.acciones += x.n; p.costo += x.n * x.costo; });
    const out = {};
    Object.entries(pos).forEach(([t, p]) => { const a = by[t], pc = p.costo / p.acciones; out[t] = {precio_compra: +pc.toFixed(2), stop: +(pc * (1 - a.stopSug / 100)).toFixed(2), objetivo: a.objetivo_mediano, acciones: p.acciones}; });
    const ta = $('alertas-txt'); ta.hidden = false;
    ta.value = Object.keys(out).length ? 'Mis posiciones para las alertas del radar:\n' + JSON.stringify(out, null, 1) : 'Primero agrega tus posiciones arriba.';
    ta.select(); if (navigator.clipboard) navigator.clipboard.writeText(ta.value).catch(() => {});
  });

  // ---------- Favoritas ----------
  const FK = 'radar-favoritas';
  const favs = () => window.rxFav ? window.rxFav() : [];
  document.querySelectorAll('.card[data-t] h3').forEach((h) => {
    const t = h.parentElement.dataset.t, b = el('button', 'star', '★'); b.type = 'button';
    const paint = () => { const on = favs().includes(t); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', (on ? 'Quitar ' : 'Marcar ') + t + ' como favorita'); };
    b.addEventListener('click', () => { const l = favs(); const i = l.indexOf(t); if (i >= 0) l.splice(i, 1); else l.push(t); localStorage.setItem(FK, JSON.stringify(l)); paint(); if (window.rxFiltrar) window.rxFiltrar(); });
    paint(); h.append(b);
  });

  fillBuy(); calcBuy(); fillSell(); calcSell(); $('p-costo').value = rows[0].precio; drawPort();
})();
