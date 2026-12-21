// ---------- Youtubers: sus estimaciones vs. tu panel de Estimaciones (solo lectura) ----------
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('yt-comp')) return;
  let Y;
  try { Y = await fetch('youtubers.json').then((r) => r.json()); } catch (e) { $('yt-msg').textContent = 'No se pudieron cargar los videos.'; return; }
  const num = (v, d = 0) => v.toLocaleString('es-CL', {minimumFractionDigits: d, maximumFractionDigits: d});
  const usd = (v, d = 0) => v == null || !isFinite(v) ? '—' : (v < 0 ? '-$' : '$') + num(Math.abs(v), d);
  const pct = (v, d = 1) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : '') + num(v, d) + '%';
  const pp = (v, d = 1) => v == null || !isFinite(v) ? '—' : num(v, d) + '%';
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const fecha = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d}-${m}-${y}`; };
  const POST = {comprar: ['Comprar', 'ok'], acumular: ['Comprar de a poco', 'ok'], mantener: ['Mantener', 'mid'], esperar: ['Esperar', 'mid'], neutral: ['Neutral', 'mid'], vender: ['Vender', 'bad'], evitar: ['Evitar', 'bad']};
  const videos = (Y.videos || []).filter((v) => v.estado === 'listo');
  let tk = null;

  const nosotros = (t) => {
    const R = window.rxEstim; if (!R || !R.B[t]) return null;
    const r = R.resumen(t), b = R.B[t], N = R.ANIOS.length, pr = R.prob(t), w = R.ESC.reduce((s, [k]) => s + (+pr[k] || 0), 0) || 1;
    const pond = (fn) => R.ESC.reduce((s, [k]) => s + fn(k) * (+pr[k] || 0), 0) / w;
    const enAnio = (a) => { const i = R.ANIOS.indexOf(+a); return i < 0 ? null : pond((k) => r[k].filas[i].precio); };
    const xb = R.x(t, 'base'), crec = (Math.pow(xb.crec.reduce((p, c) => p * (1 + c / 100), 1), 1 / N) - 1) * 100;
    const s = R.senal(t, r), bpaN = r.base.filas[N - 1].bpa, crec_bpa = b.bpa_udm > 0 && bpaN > 0 ? (Math.pow(bpaN / b.bpa_udm, 1 / N) - 1) * 100 : null;
    return {b, r, enAnio, anio: R.ANIOS[N - 1], precio: r.pond.precio, ret: r.pond.ret, crec, crec_bpa, margen: xb.margen[N - 1], per: xb.per[N - 1], per_hoy: b.per_actual, senal: R.NIV[s.nivel], met: R.met(t)};
  };
  // Precio de tu panel para el año del objetivo del youtuber (antes de 2027: se interpola desde hoy)
  const panelEn = (o, a) => {
    if (!o || !a) return null;
    const v = o.enAnio(a); if (v != null) return v;
    const a0 = +o.b.fecha_precio.slice(0, 4), p1 = o.enAnio(a0 + 1);
    return a <= a0 ? o.b.precio : p1;
  };
  const opiniones = (t) => videos.flatMap((v) => (v.opiniones || []).filter((x) => x.ticker === t).map((x) => ({...x, v})));

  const tabla = () => {
    const t = $('yt-comp'); t.replaceChildren(); $('yt-dif').replaceChildren();
    const o = nosotros(tk), b = window.rxEstim ? window.rxEstim.B[tk] : null;
    if (!o) { $('yt-msg').textContent = 'Cargando tu panel de Estimaciones…'; return; }
    $('yt-msg').textContent = `${b.empresa} cotiza a ${usd(b.precio, 2)} (cierre ${fecha(b.fecha_precio)}).`;
    const hr = el('tr'); ['Fuente', 'Postura', 'Precio objetivo', 'Año', 'vs. hoy', 'Tu panel ese año', 'Diferencia', 'Crec. ventas (año)', 'Crec. BPA (año)', 'Margen', 'PER'].forEach((h) => hr.append(el('th', null, h)));
    const th = el('thead'); th.append(hr); t.append(th);
    const body = el('tbody');
    const fila = (fuente, post, obj, anio, extra, cls) => {
      const tr = el('tr', cls || ''), td = el('td'); td.append(fuente);
      const pt = el('td'); if (post) pt.append(el('span', 'pill ' + post[1], post[0]));
      const p = panelEn(o, anio), dif = obj != null && p ? (obj / p - 1) * 100 : null;
      tr.append(td, pt, el('td', null, usd(obj) + (extra.calculo && obj != null ? ' (cálculo)' : '')), el('td', null, anio ? String(anio) : '—'), el('td', obj ? (obj >= b.precio ? 'ok' : 'bad') : '', obj ? pct((obj / b.precio - 1) * 100, 0) : '—'),
        el('td', null, cls === 'yt-our' ? '—' : usd(p)), el('td', dif == null ? '' : dif >= 0 ? 'ok' : 'bad', cls === 'yt-our' ? '—' : dif == null ? '—' : pct(dif, 0)),
        el('td', null, extra.crec_ventas == null ? '—' : pp(extra.crec_ventas)), el('td', null, extra.crec_bpa == null ? '—' : pp(extra.crec_bpa)), el('td', null, extra.margen == null ? '—' : pp(extra.margen)),
        el('td', null, extra.per_txt || (extra.per == null ? '—' : num(extra.per, 1) + 'x')));
      body.append(tr); return dif;
    };
    fila(document.createTextNode(`Tu panel (ponderado, por ${o.met}, precio al ${fecha(b.fecha_precio)})`), o.senal, o.precio, o.anio, {crec_ventas: o.crec, crec_bpa: o.crec_bpa, margen: o.margen, per_txt: `${num(o.per_hoy, 1)}x hoy → ${num(o.per, 1)}x en ${o.anio}`}, 'yt-our');
    fila(document.createTextNode(`Analistas de Wall Street (mediana, 12 meses, al ${fecha(b.fecha_precio)})`), null, b.objetivo_analistas, +b.fecha_precio.slice(0, 4) + 1, {});
    const ops = opiniones(tk), notas = [];
    ops.forEach((x) => {
      const f = el('span'), a = el('a', null, x.v.canal); a.href = x.v.url + (x.seg ? (x.v.url.includes('?') ? '&' : '?') + 't=' + x.seg : ''); a.target = '_blank'; a.rel = 'noopener';
      f.append(a); f.append(el('small', 'muted', [x.v.fecha ? ` · video del ${fecha(x.v.fecha)}` : '', x.minuto ? ` · min ${x.minuto}` : ''].join('')));
      const dif = fila(f, POST[x.postura] || ['Solo la menciona', 'mid'], x.precio_objetivo, x.anio_objetivo, x);
      if (x.cita) notas.push([x, dif]);
    });
    t.append(body);
    const d = $('yt-dif');
    if (!ops.length) { d.append(el('p', 'muted', 'Ninguno de los videos analizados habla de esta empresa.')); return; }
    const ul = el('ul');
    notas.forEach(([x, dif]) => {
      const li = el('li'); li.append(el('b', null, `${x.v.canal} (${x.v.fecha ? fecha(x.v.fecha) : 'sin fecha'}): `), document.createTextNode(x.cita));
      if (dif != null) li.append(el('span', dif >= 0 ? 'ok' : 'bad', ` (${dif >= 0 ? 'más optimista' : 'más pesimista'} que tu panel: ${pct(dif, 0)} para ${x.anio_objetivo})`));
      const cmp = [];
      if (x.per != null) cmp.push(`PER ${num(x.per, 0)}x vs. ${num(o.per_hoy, 1)}x de hoy en tu panel`);
      if (x.crec_bpa != null && o.crec_bpa != null) cmp.push(`crecimiento de la utilidad por acción ${pp(x.crec_bpa, 0)} vs. ${pp(o.crec_bpa, 1)} al año en tu escenario base (${x.crec_bpa >= o.crec_bpa ? 'ellos más optimistas' : 'tú más optimista'})`);
      if (cmp.length) li.append(el('small', 'muted', ' · ' + cmp.join(' · ')));
      ul.append(li);
    });
    d.append(el('h4', null, '¿En qué se diferencian de lo que tienes?'), ul);
  };

  const todas = () => {
    const t = $('yt-todas'); t.replaceChildren(); const R = window.rxEstim; if (!R) return;
    const T = Object.keys(R.B), fuentes = [...new Set(videos.map((v) => v.canal))];
    const hr = el('tr'); ['Empresa', 'Precio hoy', `Tu panel ${R.ANIOS[R.ANIOS.length - 1]}`, 'Analistas 12m', ...fuentes].forEach((h) => hr.append(el('th', null, h)));
    const th = el('thead'); th.append(hr); t.append(th); const body = el('tbody');
    T.forEach((x) => {
      const o = nosotros(x), b = R.B[x], tr = el('tr');
      tr.append(el('td', null, `${x} · ${b.empresa}`), el('td', null, usd(b.precio, 2)), el('td', null, usd(o.precio)), el('td', null, usd(b.objetivo_analistas)));
      fuentes.forEach((c) => {
        const op = opiniones(x).filter((y) => y.v.canal === c), td = el('td');
        if (!op.length) td.textContent = '—';
        op.forEach((y) => {
          const p = panelEn(o, y.anio_objetivo), dif = y.precio_objetivo != null && p ? (y.precio_objetivo / p - 1) * 100 : null, P = POST[y.postura];
          const dv = el('div'); if (y.v.fecha) dv.append(el('small', 'muted', fecha(y.v.fecha) + ' ')); if (P) dv.append(el('span', 'pill ' + P[1], P[0]), document.createTextNode(' '));
          if (!P) dv.append(el('span', 'pill mid', 'Solo la menciona'), document.createTextNode(' '));
          if (y.precio_objetivo == null && (y.per != null || y.crec_bpa != null)) dv.append(el('small', 'muted', [y.per != null ? `PER ${num(y.per, 0)}x` : '', y.crec_bpa != null ? `crece ${pp(y.crec_bpa, 0)}` : ''].filter(Boolean).join(' · ')));
          if (y.precio_objetivo != null) { dv.append(document.createTextNode(`${usd(y.precio_objetivo)}${y.calculo ? '*' : ''} (${y.anio_objetivo}) `)); if (dif != null) dv.append(el('small', dif >= 0 ? 'ok' : 'bad', pct(dif, 0) + ' vs. tu panel')); }
          td.append(dv);
        });
        tr.append(td);
      });
      body.append(tr);
    });
    t.append(body);
  };

  const hora = (iso) => new Date(iso).toLocaleString('es-CL', {timeZone: 'America/Santiago', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false}).replace(',', '') + ' h';
  const pintarNoticias = async () => {
    const ul = $('yt-nt'); ul.replaceChildren();
    if (Y.revisado) $('yt-rev').textContent = `Videos de los canales y noticias de tus empresas, lo más nuevo primero. Hora de Chile (las noticias de empresas traen solo la fecha si la fuente no da la hora). Canales revisados el ${Y.revisado.length > 10 ? hora(Y.revisado) : fecha(Y.revisado)}.`;
    const it = (Y.videos || []).map((v) => ({t: v.publicado || v.fecha + 'T12:00:00Z', h: !!v.publicado, tag: v.canal, cls: 'mid', txt: (v.estado === 'omitido' ? '' : 'Video: ') + v.titulo, url: v.url, sub: v.estado === 'omitido' ? 'sin datos de tus empresas' : ''}));
    try {
      const D = await fetch('estimaciones.json').then((r) => r.json());
      Object.entries(D.extra || {}).forEach(([t, x]) => (x.noticias || []).forEach((n) => it.push({t: n.hora || n.fecha + 'T12:00:00Z', h: !!n.hora, tag: t, cls: n.impacto === 'positivo' ? 'ok' : n.impacto === 'negativo' ? 'bad' : 'mid', txt: n.titulo, url: n.url, sub: n.fuente})));
    } catch (e) { /* sin noticias de empresas */ }
    it.sort((a, c) => c.t.localeCompare(a.t)).slice(0, 15).forEach((n) => {
      const li = el('li'), tm = el('time', null, n.h ? hora(n.t) : fecha(n.t.slice(0, 10))), d = el('span'), a = el('a', null, n.txt);
      tm.setAttribute('datetime', n.t); a.href = n.url; a.target = '_blank'; a.rel = 'noopener'; d.append(a); if (n.sub) d.append(el('small', 'muted', ' · ' + n.sub));
      li.append(tm, el('span', 'pill ' + n.cls, n.tag), d); ul.append(li);
    });
    if (ul.children.length > 6) { const bt = el('button', 'btn ghost yt-mas', 'Ver todas'); bt.type = 'button'; bt.addEventListener('click', () => { ul.classList.toggle('todas'); bt.textContent = ul.classList.contains('todas') ? 'Ver menos' : 'Ver todas'; }); ul.after(bt); }
  };

  const pintarVideos = () => {
    const c = $('yt-videos'); c.replaceChildren();
    const om = (Y.videos || []).filter((v) => v.estado === 'omitido');
    (Y.videos || []).filter((v) => v.estado !== 'omitido').forEach((v) => {
      const d = el('div', 'yt-v'), h = el('h4'), a = el('a', null, v.titulo || v.url); a.href = v.url; a.target = '_blank'; a.rel = 'noopener';
      h.append(a); d.append(h, el('small', 'muted', [v.canal, v.fecha ? fecha(v.fecha) : '', v.tipo].filter(Boolean).join(' · ')));
      if (v.estado !== 'listo') { d.append(el('p', 'mid', v.pendiente || 'Pendiente: aún no se lee el contenido de este video.')); if (v.descripcion) d.append(el('p', null, v.descripcion)); c.append(d); return; }
      if (v.resumen) d.append(el('p', null, v.resumen));
      if (v.aviso) d.append(el('p', 'mid', v.aviso));
      if (v.mercado && v.mercado.length) { d.append(el('b', null, 'Visión del mercado')); const ul = el('ul'); v.mercado.forEach((m) => ul.append(el('li', null, m))); d.append(ul); }
      if (v.fuentes && v.fuentes.length) { const f = el('small', 'muted', 'Fuentes: '); v.fuentes.forEach(([n, u], i) => { const l = el('a', null, n); l.href = u; l.target = '_blank'; l.rel = 'noopener'; if (i) f.append(document.createTextNode(' · ')); f.append(l); }); d.append(f); }
      c.append(d);
    });
    if (om.length) {
      const p = el('p', 'muted', 'Otros videos recientes, sin datos de tus empresas: ');
      om.forEach((v, i) => { const l = el('a', null, `${v.titulo} (${v.canal}, ${fecha(v.fecha)})`); l.href = v.url; l.target = '_blank'; l.rel = 'noopener'; if (i) p.append(document.createTextNode(' · ')); p.append(l); });
      c.append(p);
    }
  };

  const etiquetar = (t) => { t.classList.add('yt-st'); const hs = [...t.querySelectorAll('thead th')].map((h) => h.textContent); t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { td.setAttribute('data-label', hs[i] || ''); td.classList.toggle('yt-nd', i > 0 && /^[—\s]*$/.test(td.textContent)); })); };
  const iniciar = () => {
    const R = window.rxEstim; if (!R) return;
    if (!tk) { Object.keys(R.B).forEach((t) => $('yt-tk').add(new Option(`${t} · ${R.B[t].empresa}`, t))); tk = Object.keys(R.B)[0]; $('yt-tk').value = tk; }
    tabla(); todas(); etiquetar($('yt-comp')); etiquetar($('yt-todas'));
  };
  $('yt-tk').addEventListener('change', () => { tk = $('yt-tk').value; tabla(); etiquetar($('yt-comp')); });
  pintarVideos(); pintarNoticias();
  window.addEventListener('rx-estim', iniciar); iniciar();
  window.addEventListener('hashchange', () => { if (location.hash === '#youtubers') iniciar(); });
})();
