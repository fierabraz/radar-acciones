"""Pestañas «TIKR vs <empresa>» (una por empresa): compara las cifras de TIKR con los estados financieros
oficiales de cada empresa (build/tikr_meta.json para Meta y build/tikr_otras.json
para Alphabet, Microsoft y Amazon). Genera el HTML de la sección y tikr_vs_meta.csv
(con columna empresa) en la raíz del sitio."""
import json, html, csv, os
from excel_tikr import generar as _excel

SHEET_ID = '1RBhaax4HbJwLUyzfiRjGm5iFsuwectmUDGyNU5VFgNU'
CSV_URL = 'https://fierabraz.github.io/radar-acciones/tikr_vs_meta.csv'
e = html.escape


def _num(v, dec=0):
    if v is None:
        return '—'
    return f'{v:,.{dec}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')


def _diff(m, t):
    if m is None or t is None:
        return None, None
    d = t - m
    p = None if m == 0 else d / abs(m) * 100
    return d, p


def _coincide(m, t, dec=0):
    d, _ = _diff(m, t)
    if d is None:
        return None
    return abs(d) <= (0.011 if dec else 1.5)


def _empresas(B):
    meta = json.load(open(os.path.join(B, 'tikr_meta.json')))
    otras = []
    p = os.path.join(B, 'tikr_otras.json')
    if os.path.exists(p):
        otras = json.load(open(p))['empresas']
    return [meta] + otras


def _bloque(emp, primero):
    anios = emp['anios']
    n_ok = n_bad = 0
    bloques = []
    for m in emp['metricas']:
        dec = m.get('dec', 0)
        flags = [_coincide(mv, tv, dec) for mv, tv in zip(m['meta'], m['tikr'])]
        malos = [anios[i] for i, c in enumerate(flags) if c is False]
        if malos:
            n_bad += 1
        else:
            n_ok += 1
        peor = None
        for i, c in enumerate(flags):
            if c is False:
                _, p = _diff(m['meta'][i], m['tikr'][i])
                if p is not None and (peor is None or abs(p) > abs(peor[1])):
                    peor = (anios[i], p)
        if malos:
            txt = f'Difiere en {len(malos)} de {sum(1 for c in flags if c is not None)} periodos'
            if peor:
                txt += f' · máx. {"+" if peor[1] > 0 else ""}{peor[1]:.1f}% ({peor[0]})'.replace('.', ',')
            pill = f'<span class="pill bad">{e(txt)}</span>'
        elif all(c is None for c in flags):
            pill = '<span class="pill">Sin dato oficial</span>'
        else:
            pill = '<span class="pill ok">Coincide</span>'
        th = ''.join(f'<th>{e(a)}</th>' for a in anios)
        fm = ''.join(f'<td>{_num(v, dec)}</td>' for v in m['meta'])
        ft = ''.join(f'<td class="{"bad b" if c is False else ""}">{_num(v, dec)}</td>' for v, c in zip(m['tikr'], flags))
        fd = []
        for mv, tv, c in zip(m['meta'], m['tikr'], flags):
            d, p = _diff(mv, tv)
            if d is None:
                fd.append('<td class="muted">—</td>')
            elif c:
                fd.append('<td class="ok">✓</td>')
            else:
                ps = '' if p is None else f'<br><small>{"+" if p > 0 else ""}{p:.1f}%</small>'.replace('.', ',')
                fd.append(f'<td class="bad">{"+" if d > 0 else ""}{_num(d, dec)}{ps}</td>')
        bloques.append(f'''<details class="tm"{' open' if malos else ''}><summary><b>{e(m["nombre"])}</b> <span class="muted">{e(m["grupo"])} · fila TIKR «{e(m["tikr_fila"])}»</span> {pill}</summary>
<div class="tw"><table><thead><tr><th>Fuente</th>{th}</tr></thead><tbody>
<tr><td>{e(emp["nombre"])} (oficial)</td>{fm}</tr><tr><td>TIKR</td>{ft}</tr><tr><td>Diferencia</td>{''.join(fd)}</tr>
</tbody></table></div><p class="muted">{e(m["nota"])}</p></details>''')
    lis = ''.join(f'<li><b>{e(t)}.</b> {e(x)}</li>' for t, x in emp['errores'])
    k = emp['kpi']
    total = n_ok + n_bad
    periodo = f'{anios[0]} a {anios[-2]} y últimos 12 meses'
    oculto = '' if primero else ' hidden'
    return f'''<div class="tm-emp" data-emp="{e(emp["ticker"])}"{oculto}>
<div class="kpis">
<div class="card kpi"><span>Métricas revisadas</span><b>{total}</b><small>{e(periodo)}</small></div>
<div class="card kpi"><span>Coinciden</span><b class="ok">{n_ok}</b><small>Sin diferencias</small></div>
<div class="card kpi"><span>Con diferencias</span><b class="bad">{n_bad}</b><small>Ver abajo en qué falla</small></div>
<div class="card kpi"><span>{e(k[0])}</span><b class="bad">{e(k[1])}</b><small>{e(k[2])}</small></div>
</div>
<div class="card"><h3>En qué se equivoca TIKR con {e(emp["nombre"])}</h3><ol class="tm-list">{lis}</ol><p class="muted"><b>Lo que sí está bien:</b> {e(emp["ok_txt"])}</p></div>
<div class="card"><h3>Comparación por métrica: {e(emp["nombre"])}</h3><p class="muted">{e(emp["corte_udm"])} Se considera que coincide si la diferencia es de 1 millón o menos (redondeo).</p>{''.join(bloques)}
<p class="muted">Fuentes oficiales: {e(emp["fuente_txt"])} (<a href="{e(emp["fuente_oficial"])}" target="_blank" rel="noopener">enlace</a>). Revisado el 20 dic 2026.</p></div>
</div>'''


def construir(B, R):
    emps = _empresas(B)
    with open(os.path.join(R, 'tikr_vs_meta.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['empresa', 'grupo', 'metrica', 'fila_tikr', 'periodo', 'oficial', 'tikr', 'diferencia', 'diferencia_pct', 'coincide', 'nota'])
        for emp in emps:
            for m in emp['metricas']:
                for i, a in enumerate(emp['anios']):
                    mv, tv = m['meta'][i], m['tikr'][i]
                    if mv is None and tv is None:
                        continue
                    d, p = _diff(mv, tv)
                    c = _coincide(mv, tv, m.get('dec', 0))
                    w.writerow([emp['ticker'], m['grupo'], m['nombre'], m['tikr_fila'], a, '' if mv is None else mv, '' if tv is None else tv,
                                '' if d is None else round(d, 2), '' if p is None else round(p, 2),
                                '' if c is None else ('sí' if c else 'no'), m['nota']])
    pe = os.path.join(B, 'tikr_is_full.json')
    _est = json.load(open(pe)) if os.path.exists(pe) else {}
    secciones = []
    nav = []
    for i, x in enumerate(emps):
        sid = 'tikr' if i == 0 else 'tikr-' + x['ticker'].lower()
        xl = f'tikr_vs_{x["ticker"].lower()}.xlsx'
        _excel(x, os.path.join(R, xl), _est.get(x['ticker']))
        nav.append(f'<a href="#{sid}">TIKR vs {e(x["nombre"])}</a>')
        extra = ''
        if i == 0:
            extra = f'''<div class="card"><h3>Planilla en línea</h3><p class="muted">Tu planilla de Google Sheets. Para llenarla con la comparación de las 4 empresas, escribe en la celda A1: <code>=IMPORTDATA("{CSV_URL}")</code></p>
<div class="sheet"><iframe src="https://docs.google.com/spreadsheets/d/{SHEET_ID}/htmlview?widget=true&amp;headers=false" title="Planilla de Google" loading="lazy"></iframe></div>
<p><a class="btn ghost" href="https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit?usp=sharing" target="_blank" rel="noopener">Abrir en Google Sheets</a></p></div>'''
        intro = x.get('nota_tikr') or 'Cifras de TIKR leídas directo de app.tikr.com el 20 dic 2026.'
        secciones.append(f'''<section id="{sid}" class="tab" data-tab><div class="head"><h2>TIKR vs. {e(x["nombre"])}</h2><p>Las cifras de TIKR comparadas con los estados financieros oficiales de {e(x["nombre"])}. Lo oficial siempre manda. Millones de US$. {e(intro)}</p></div>
{_bloque(x, True)}
<div class="card"><h3>Descargar</h3><p><a class="btn" href="{xl}" download>Excel: TIKR vs. {e(x["nombre"])}</a> <a class="btn ghost" href="tikr_vs_meta.csv">CSV de las 4 empresas</a></p><p class="muted">El Excel trae los errores de TIKR, las cifras clave más las que no coinciden (con la diferencia calculada con fórmulas){' y el estado de resultados completo de TIKR, línea por línea' if x['ticker'] in _est else ''}.</p></div>
{extra}
<p class="warn">Información educativa, no es asesoría financiera.</p>
</section>''')
    return '\n'.join(secciones), ''.join(nav)
