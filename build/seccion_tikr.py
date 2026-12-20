"""Pestaña «TIKR vs Meta»: compara las cifras de TIKR de la planilla de valoración
con las oficiales de investor.atmeta.com (build/tikr_meta.json).
Genera el HTML de la sección y tikr_vs_meta.csv en la raíz del sitio."""
import json, html, csv, os

SHEET_ID = '1RBhaax4HbJwLUyzfiRjGm5iFsuwectmUDGyNU5VFgNU'
CSV_URL = 'https://fierabraz.github.io/radar-acciones/tikr_vs_meta.csv'
e = html.escape


def _num(v, dec=0):
    if v is None:
        return '—'
    s = f'{v:,.{dec}f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return s


def _diff(m, t):
    if m is None or t is None:
        return None, None
    d = t - m
    p = None if m == 0 else d / abs(m) * 100
    return d, p


def _coincide(m, t, dec=0):
    d, p = _diff(m, t)
    if d is None:
        return None
    tol = 0.011 if dec else 1.5
    return abs(d) <= tol


def construir(B, R):
    data = json.load(open(os.path.join(B, 'tikr_meta.json')))
    anios = data['anios']
    # ---- CSV (para la planilla de Google con =IMPORTDATA) ----
    with open(os.path.join(R, 'tikr_vs_meta.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['grupo', 'metrica', 'fila_tikr', 'periodo', 'meta_oficial', 'tikr', 'diferencia', 'diferencia_pct', 'coincide', 'nota'])
        for m in data['metricas']:
            for i, a in enumerate(anios):
                mv, tv = m['meta'][i], m['tikr'][i]
                if mv is None and tv is None:
                    continue
                d, p = _diff(mv, tv)
                c = _coincide(mv, tv, m.get('dec', 0))
                w.writerow([m['grupo'], m['nombre'], m['tikr_fila'], a, mv if mv is not None else '', tv if tv is not None else '',
                            '' if d is None else round(d, 2), '' if p is None else round(p, 2),
                            '' if c is None else ('sí' if c else 'no'), m['nota']])
    # ---- HTML ----
    n_ok = n_bad = 0
    bloques = []
    for m in data['metricas']:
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
                d, p = _diff(m['meta'][i], m['tikr'][i])
                if p is not None and (peor is None or abs(p) > abs(peor[1])):
                    peor = (anios[i], p)
        if malos:
            txt = f'Difiere en {len(malos)} de {sum(1 for c in flags if c is not None)} periodos'
            if peor:
                txt += f' · máx. {"+" if peor[1] > 0 else ""}{peor[1]:.1f}% ({peor[0]})'.replace('.', ',')
            pill = f'<span class="pill bad">{e(txt)}</span>'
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
<tr><td>Meta (oficial)</td>{fm}</tr><tr><td>TIKR</td>{ft}</tr><tr><td>Diferencia</td>{''.join(fd)}</tr>
</tbody></table></div><p class="muted">{e(m["nota"])}</p></details>''')

    errores = [
        ('Resultado operativo (EBIT) inflado cuando hay multas o reestructuraciones',
         'TIKR saca del EBIT la multa de la FTC de 2019 (US$5.000 M), la reestructuración de 2022 (US$4.611 M) y en los últimos 12 meses US$11.890 M de cargos legales (Meta informó 2.400 en el 2T 2026 y 9.890 en el 3T 2026). Meta los reporta como gasto operativo. En UDM el EBIT de TIKR es US$91.270 M contra US$79.380 M oficiales (+15,0%). Tu planilla toma este EBIT y calcula la utilidad neta como EBIT + intereses − impuestos, así que esos cargos nunca se restan: en la hoja 1.IS la utilidad neta de 2019 sale 23.563 (real 18.485, +27%) y la de 2022 sale 28.212 (real 23.200, +22%).'),
        ('Recompras infladas: en UDM Meta no recompró nada',
         'TIKR suma a «Repurchase of Common Stock» los impuestos que Meta paga al entregar acciones a sus empleados. En UDM muestra US$17.040 M de recompras, pero Meta no recompra acciones desde el 3T 2025: todo eso son impuestos. En 2025: US$44.648 M en TIKR contra US$26.248 M reales (+70%). Afecta la «Asignación de capital» de tu hoja 2.FCF.'),
        ('Flujo de caja libre más alto que el oficial',
         'Meta resta del FCF los pagos de arrendamientos financieros; TIKR no. UDM: US$28.649 M en TIKR contra US$25.126 M oficiales (+14%). 2025: US$46.109 M contra US$43.585 M (+5,8%).'),
        ('Cargos legales que no cuadran',
         'TIKR excluye US$11.890 M de «acuerdos legales» en los últimos 12 meses, pero Meta informó US$12.290 M (2.400 en el 2T y 9.890 en el 3T 2026). Tu planilla del 25 nov tenía 9.890, así que TIKR ya cambió la cifra después de que la descargaste.'),
        ('Tu planilla quedó desactualizada',
         'Desde el 25 nov TIKR corrigió los últimos 12 meses: ya no copia de 2025 la ganancia en inversiones, el tipo de cambio ni otros no operativos, e intereses pagados pasó de 696 a 1.461. Pero subió el EBIT de 89.270 a 91.270 y la deuda total de 112.095 a 114.842. Conviene volver a descargar los datos antes de valorar.'),
        ('Activo fijo (PP&E) y deuda con arriendos incluidos',
         'TIKR suma al PP&E los derechos de uso por arriendos operativos (UDM 279.798 contra 253.222 oficial) y a la deuda los pasivos por arriendo (114.842 contra 80.922 en bonos). No es un error de cifra sino de definición, pero cambia la deuda neta y el capital invertido.'),
        ('Gastos movidos entre Marketing y Gastos generales',
         'Desde 2023 TIKR pasa unos US$2.000 a 2.100 M de Gastos generales a Marketing. La suma de ambos coincide, así que no afecta el EBIT.'),
        ('La columna «2026» no es el año 2026',
         'En las hojas 7, 8 y 9 la columna con fecha 31 dic 2026 es en realidad UDM al 30 sep 2026 (la misma cifra que la columna LTM). El año 2026 completo se publica a fines de enero de 2027.'),
    ]
    lis = ''.join(f'<li><b>{e(t)}.</b> {e(x)}</li>' for t, x in errores)
    ok_txt = 'Ventas, utilidad neta, utilidad por acción, impuestos, flujo operativo, CapEx, compensación en acciones, dividendos, caja y patrimonio coinciden en todos los años.'
    total = n_ok + n_bad
    return f'''<section id="tikr" class="tab" data-tab><div class="head"><h2>TIKR vs. Meta</h2><p>Las cifras de TIKR (leídas directo de app.tikr.com el 20 dic 2026 para 2023 a los últimos 12 meses, y de tu planilla del 25 nov para 2017 a 2022, que la cuenta gratis de TIKR no muestra) comparadas con los estados financieros oficiales de <a href="{e(data["fuente_oficial"])}" target="_blank" rel="noopener">investor.atmeta.com</a>. Lo oficial siempre manda. Millones de US$.</p></div>
<div class="kpis">
<div class="card kpi"><span>Métricas revisadas</span><b>{total}</b><small>2017 a 2025 y últimos 12 meses</small></div>
<div class="card kpi"><span>Coinciden</span><b class="ok">{n_ok}</b><small>Sin diferencias</small></div>
<div class="card kpi"><span>Con diferencias</span><b class="bad">{n_bad}</b><small>Ver abajo en qué falla</small></div>
<div class="card kpi"><span>EBIT UDM de TIKR</span><b class="bad">+15,0%</b><small>Más alto que el oficial</small></div>
</div>
<div class="card"><h3>En qué se equivoca TIKR</h3><ol class="tm-list">{lis}</ol><p class="muted"><b>Lo que sí está bien:</b> {e(ok_txt)}</p></div>
<div class="card"><h3>Comparación por métrica</h3><p class="muted">{e(data["corte_udm"])} Se considera que coincide si la diferencia es de 1 millón o menos (redondeo).</p>{''.join(bloques)}
<p class="muted">Fuentes oficiales: comunicados de resultados del 4T de cada año (2017 a 2025) y del 3T 2026, y las planillas descargables de resultados y balance del 3T 2026, todo en investor.atmeta.com. Revisado el 20 dic 2026. <a href="tikr_vs_meta.csv">Descargar la comparación en CSV</a>.</p></div>
<div class="card"><h3>Planilla en línea</h3><p class="muted">Tu planilla de Google Sheets. Para llenarla con esta comparación, escribe en la celda A1: <code>=IMPORTDATA("{CSV_URL}")</code></p>
<div class="sheet"><iframe src="https://docs.google.com/spreadsheets/d/{SHEET_ID}/htmlview?widget=true&amp;headers=false" title="Planilla de Google: Meta" loading="lazy"></iframe></div>
<p><a class="btn ghost" href="https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit?usp=sharing" target="_blank" rel="noopener">Abrir en Google Sheets</a></p></div>
<p class="warn">Información educativa, no es asesoría financiera.</p>
</section>'''
