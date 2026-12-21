"""Panel de estimaciones y planilla online.

Lee las cifras oficiales (tikr_meta.json, tikr_otras.json), el precio del día
(acciones_full.json) y los supuestos de partida (estimaciones_supuestos.json).
Escribe en la raíz del sitio:
  - estimaciones.json: datos base + supuestos, para la pestaña Estimaciones.
  - planilla.csv: una fila por empresa con los datos del día (para IMPORTDATA).
  - escenarios.csv: los supuestos de partida de cada escenario.
  - planilla-online.xlsx: plantilla para subir a Google Sheets, que lee los dos CSV solos.
"""
import csv, json, os, datetime

URL = 'https://fierabraz.github.io/radar-acciones/'
TICKERS = ['META', 'GOOGL', 'MSFT', 'AMZN']
IMPUESTO_NORMAL = 0.17  # para pasar de margen operativo a un margen neto "normal"
ESC = [('pes', 'Pesimista'), ('base', 'Base'), ('opt', 'Optimista')]


def _oficial(B):
    out = {}
    m = json.load(open(os.path.join(B, 'tikr_meta.json')))
    out['META'] = {'anios': m['anios'], 'corte': m.get('corte_udm', ''), 'm': {x['id']: x['meta'] for x in m['metricas']}}
    for e in json.load(open(os.path.join(B, 'tikr_otras.json')))['empresas']:
        out[e['ticker']] = {'anios': e['anios'], 'corte': e.get('corte_udm', ''), 'm': {x['id']: x['meta'] for x in e['metricas']}}
    return out


def base(B):
    of = _oficial(B)
    precios = {a['ticker']: a for a in json.load(open(os.path.join(B, 'acciones_full.json')))['rows']}
    pa = json.load(open(os.path.join(B, 'precios_anuales.json')))['cierres'] if os.path.exists(os.path.join(B, 'precios_anuales.json')) else {}
    res = {}
    for t in TICKERS:
        o, a = of[t], precios[t]
        m = o['m']
        u = lambda k: m.get(k, [None])[-1]
        n = len(o['anios'])
        # acciones (millones) = utilidad / utilidad por acción; si falta, la del año anterior
        accs = []
        for i in range(n):
            accs.append(m['neta'][i] / m['bpa'][i] if m['bpa'][i] and m['neta'][i] else (accs[-1] if accs else None))
        acc = accs[-1]
        v = m['ventas']
        completos = n - 1  # años completos (el último es UDM)
        crec_1a = (v[-2] / v[-3] - 1) * 100
        crec_n = ((v[-2] / v[0]) ** (1 / (completos - 1)) - 1) * 100
        caja, deuda = u('caja') or 0, u('deuda') or 0
        ebit = u('ebit')
        imp_hoy = u('imp') / (u('neta') + u('imp')) * 100
        g = lambda k, i: (m.get(k) or [None] * n)[i]
        # Cash Flow: todos los años disponibles (cifras oficiales)
        flujo = []
        for i in range(n):
            ac = accs[i]; eb = m['ebit'][i]; da = g('da', i)
            flujo.append({'anio': o['anios'][i], 'ventas': v[i], 'ebit': eb, 'da': da, 'ebitda': eb + da if da is not None else None,
                          'imp': g('imp', i), 'cfo': g('cfo', i), 'capex': g('capex', i), 'fcf': g('fcf', i),
                          'recompras': g('recompras', i) or 0, 'div': g('div', i) or 0, 'sbc': g('sbc', i), 'acciones': round(ac, 1) if ac else None,
                          'neta': g('neta', i), 'patrimonio': g('patrimonio', i), 'deuda': g('deuda', i), 'caja': g('caja', i),
                          'precio': a['precio'] if o['anios'][i] == 'UDM' else pa.get(t, {}).get(o['anios'][i])})
        da_pct = round(u('da') / v[-1] * 100, 1) if u('da') else None
        # últimos 3 años completos + UDM, para la tabla año a año
        hist = []
        for i in range(max(0, n - 4), n):
            ac = accs[i]; div = (m.get('div') or [None] * n)[i]
            hist.append({'anio': o['anios'][i], 'ventas': v[i], 'ebit': m['ebit'][i], 'neta': m['neta'][i],
                         'imp': round(m['imp'][i] / (m['neta'][i] + m['imp'][i]) * 100, 1) if m['imp'][i] else None,
                         'acciones': round(ac, 1) if ac else None, 'bpa': round(m['neta'][i] / ac, 2) if ac else None,
                         'dps': round(div / ac, 2) if div and ac else 0,
                         'payout': round(div / m['neta'][i] * 100, 1) if div else 0,
                         'da': g('da', i), 'capex': g('capex', i), 'cfo': g('cfo', i), 'fcf': g('fcf', i), 'imp_usd': g('imp', i)})
        bpa_ant = m['neta'][-3] / accs[-3] if accs[-3] else None
        res[t] = {
            'ticker': t, 'empresa': a['empresa'],
            'precio': a['precio'], 'fecha_precio': a['fecha_precio'],
            'cambio_7d_pct': a.get('cambio_7d_pct'), 'cambio_1m_pct': a.get('cambio_1m_pct'),
            'objetivo_analistas': a['objetivo_mediano'],
            'ventas_udm': v[-1], 'ebit_udm': ebit, 'utilidad_udm': u('neta'),
            'cfo_udm': u('cfo'), 'capex_udm': u('capex'), 'fcf_udm': u('fcf'),
            'caja': caja, 'deuda': deuda, 'caja_neta': caja - deuda,
            'acciones_mill': round(acc, 1),
            'bpa_udm': round(u('neta') / acc, 2),
            'per_actual': round(a['precio'] / (u('neta') / acc), 1),
            'margen_ebit': round(ebit / v[-1] * 100, 1),
            'margen_neto_udm': round(u('neta') / v[-1] * 100, 1),
            'margen_neto_normal': round(ebit / v[-1] * (1 - IMPUESTO_NORMAL) * 100, 1),
            'impuesto_udm': round(imp_hoy, 1),
            'crec_ultimo_anio': round(crec_1a, 1),
            'crec_hist': round(crec_n, 1), 'anios_hist': completos - 1,
            'crec_3a': round(((v[-2] / v[-5]) ** (1 / 3) - 1) * 100, 1) if completos >= 4 else None,
            'margen_ebit_ultimo_anio': round(m['ebit'][-2] / v[-2] * 100, 1),
            'margen_ebit_hist': round(sum(m['ebit'][i] / v[i] for i in range(completos)) / completos * 100, 1),
            'crec_bpa_ultimo_anio': round((m['neta'][-2] / accs[-2] / bpa_ant - 1) * 100, 1) if bpa_ant else None,
            'crec_bpa_hist': round(((m['neta'][-2] / accs[-2]) / (m['neta'][0] / accs[0])) ** (1 / (completos - 1)) * 100 - 100, 1) if accs[0] else None,
            'ultimo_anio': o['anios'][-2], 'primer_anio': o['anios'][0], 'corte_udm': o['corte'],
            'historico': hist, 'flujo': flujo,
            'da_pct': da_pct, 'da_udm': u('da'), 'ebitda_udm': ebit + u('da') if u('da') else None,
        }
    return res


def expandir(b, s, n):
    """Supuestos compactos (inicio/fin) a valores año por año."""
    lin = lambda a, z, i: round(a + (z - a) * i / (n - 1), 2)
    return {'crec': [lin(s['crec_ini'], s['crec_fin'], i) for i in range(n)],
            'margen': [round(b['margen_ebit'] + (s['margen_ebit'] - b['margen_ebit']) * (i + 1) / n, 2) for i in range(n)],
            'imp': [s['impuesto']] * n, 'acc': [s['acciones']] * n, 'payout': [s['payout']] * n, 'per': [s['per']] * n,
            'capex': _lista(s.get('capex_mant', b['da_pct']), n), 'pfcf': _lista(s.get('pfcf', s['per']), n),
            'mocf': _lista(s.get('ev_ocf', s['per']), n), 'mebitda': _lista(s.get('ev_ebitda', s['per']), n), 'mebit': _lista(s.get('ev_ebit', s['per']), n)}


def _lista(v, n):
    return list(v) if isinstance(v, list) else [v] * n


def proyectar(b, x, anios, metodo='prom'):
    """Misma cuenta que estimaciones.js. x = supuestos año por año.
    metodo: 'per' (PER ex cash), 'fcf' (EV/FCF), 'ocf' (EV/OCF), 'ebitda' (EV/EBITDA), 'ebit' (EV/EBIT) o 'prom' (promedio de los cinco).
    Todos: (métrica del año × múltiplo + caja neta de hoy) ÷ acciones del año."""
    filas = []; v, a, dac = b['ventas_udm'], b['acciones_mill'], 0
    for i, y in enumerate(anios):
        v *= 1 + x['crec'][i] / 100; a *= 1 + x['acc'][i] / 100
        ebit = v * x['margen'][i] / 100; util = ebit * (1 - x['imp'][i] / 100); bpa = util / a
        dps = bpa * x['payout'][i] / 100; dac += dps
        ebitda = ebit + v * (b['da_pct'] or 0) / 100; imp = ebit * x['imp'][i] / 100; capex = v * x['capex'][i] / 100
        fcf = ebitda - imp - capex
        ocf = ebitda - imp
        pm = {'per': util * x['per'][i], 'fcf': fcf * x['pfcf'][i], 'ocf': ocf * x['mocf'][i], 'ebitda': ebitda * x['mebitda'][i], 'ebit': ebit * x['mebit'][i]}
        pm = {k: (v + b['caja_neta']) / a for k, v in pm.items()}
        p_per, p_fcf = pm['per'], pm['fcf']
        precio = pm.get(metodo, sum(pm.values()) / len(pm))
        tot = (precio + dac) / b['precio']
        filas.append({'anio': y, 'ventas': v, 'ebit': ebit, 'utilidad': util, 'acciones': a, 'bpa': bpa, 'dps': dps,
                      'ebitda': ebitda, 'impuestos': imp, 'capex': capex, 'fcf': fcf, 'fcfps': fcf / a,
                      'ocf': ocf, 'precio_per': p_per, 'precio_fcf': p_fcf, 'precios': pm, 'precio': precio, 'div_acum': dac, 'retorno_total': (tot - 1) * 100, 'irr': (tot ** (1 / (i + 1)) - 1) * 100})
    return filas


def _csvs(R, b, sup):
    # El orden de las primeras columnas no se cambia: la planilla de Google de Oscar las lee por posición. Columnas nuevas, al final.
    cols = ['ticker', 'empresa', 'fecha_precio', 'precio', 'objetivo_analistas', 'per_actual', 'ventas_udm', 'crec_ultimo_anio', 'crec_3a',
            'ebit_udm', 'margen_ebit', 'utilidad_udm', 'margen_neto_udm', 'margen_neto_normal', 'acciones_mill', 'bpa_udm',
            'cfo_udm', 'capex_udm', 'fcf_udm', 'caja', 'deuda', 'caja_neta', 'corte_udm',
            'cambio_7d_pct', 'crec_hist', 'impuesto_udm', 'da_udm', 'ebitda_udm']
    with open(os.path.join(R, 'planilla.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(cols)
        for t in TICKERS: w.writerow([b[t][c] if b[t].get(c) is not None else '' for c in cols])
    with open(os.path.join(R, 'escenarios.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['ticker', 'escenario', 'prob', 'crec_ini', 'crec_fin', 'margen_ebit', 'impuesto', 'acciones', 'payout', 'per', 'precio_2031', 'retorno_anual', 'nota',
                    'capex_mant_2031', 'pfcf_2031', 'precio_2031_cash_flow', 'precio_2031_promedio'])
        for t in TICKERS:
            for k, nom in ESC:
                s = sup['empresas'][t][k]
                x = expandir(b[t], s, len(sup['anios']))
                p = proyectar(b[t], x, sup['anios'], 'per')[-1]; pr = proyectar(b[t], x, sup['anios'])[-1]
                # precio_2031 y retorno_anual siguen siendo por PER (como antes); las columnas nuevas van al final
                w.writerow([t, nom, sup['prob'][k], s['crec_ini'], s['crec_fin'], s['margen_ebit'], s['impuesto'], s['acciones'], s['payout'], s['per'],
                            round(p['precio'], 2), round(p['irr'], 1), s['nota'], x['capex'][-1], x['pfcf'][-1], round(p['precio_fcf'], 2), round(pr['precio'], 2)])
    return cols


def _xlsx(R, b, sup, cols):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.utils import get_column_letter as L
    NAR = PatternFill('solid', fgColor='FCE4CC'); GRIS = PatternFill('solid', fgColor='EEF1F6'); AM = PatternFill('solid', fgColor='FFF6D6')
    B_ = Font(bold=True); H1 = Font(bold=True, size=14); AZ = Font(color='1F4FD1')
    wb = Workbook()
    ws = wb.active; ws.title = 'Léeme'
    txt = [
        ('Planilla online del Radar de acciones', H1), ('',),
        ('Cómo usarla', B_),
        ('1. Sube este archivo a Google Drive y ábrelo con Google Sheets (Archivo > Importar, o doble clic en Drive).',),
        ('2. La hoja "Datos" se llena sola con =IMPORTDATA: precio del día, cambio de la semana, objetivo de analistas y cifras oficiales de los últimos 12 meses.',),
        ('   El sitio la actualiza cada día hábil después del cierre; Google vuelve a leerla cada hora aprox.',),
        ('3. La hoja "Precio en vivo" usa =GOOGLEFINANCE (con unos 20 minutos de retraso).',),
        ('4. En "Estimaciones" cambia solo las celdas naranjas (en azul), año por año, como en el modelo de TIKR: crecimiento de ventas, margen operativo,',),
        ('   impuestos, cambio de acciones, % de dividendos y PER. Todo lo demás se recalcula: precio objetivo, dividendos, retorno total y anual, y precio máximo de compra.',),
        ('5. "Escenarios del sitio" trae los supuestos de partida que usa la pestaña Estimaciones del sitio (también con IMPORTDATA).',), ('',),
        ('Qué se actualiza solo y qué no', B_),
        ('- Solo: el precio, el cambio de la semana, el objetivo de los analistas y el PER actual (cada día hábil).',),
        ('- Cuando hay resultados trimestrales: ventas, utilidad, flujo de caja, caja y deuda (los actualiza Claude cuando se lo pides).',),
        ('- Nunca solo: tus estimaciones. Eso es tu trabajo de inversionista.',), ('',),
        ('Cómo se calcula (igual que el sitio)', B_),
        ('Ventas: parten de los últimos 12 meses y crecen el % de cada año. Resultado operativo = ventas x margen. Utilidad = resultado operativo x (1 - impuestos).',),
        ('Precio objetivo de cada año = (utilidad x PER + caja neta de hoy) / acciones de ese año. Dividendo por acción = utilidad por acción x % de dividendos.',),
        ('Retorno total = (precio objetivo + dividendos acumulados) / precio de hoy - 1. Retorno anual = (1 + retorno total) ^ (1 / años) - 1.',),
        ('Precio máximo de compra = (precio 2031 + dividendos acumulados) / (1 + retorno que buscas) ^ 5.',), ('',),
        ('Información educativa, no es asesoría financiera.', Font(italic=True, color='666666')),
    ]
    for i, t in enumerate(txt, 1):
        c = ws.cell(i, 1, t[0])
        if len(t) > 1: c.font = t[1]
    ws.column_dimensions['A'].width = 140

    d = wb.create_sheet('Datos')
    d['A1'] = f'=IMPORTDATA("{URL}planilla.csv",",","en_US")'
    e2 = wb.create_sheet('Escenarios del sitio')
    e2['A1'] = f'=IMPORTDATA("{URL}escenarios.csv",",","en_US")'
    v = wb.create_sheet('Precio en vivo')
    for j, h in enumerate(['Ticker', 'Precio', 'Cambio hoy %', 'PER', 'Cap. de mercado (US$ mil M)', 'Máx. 52 semanas', 'Mín. 52 semanas'], 1):
        v.cell(1, j, h).font = B_
    for i, t in enumerate(TICKERS, 2):
        v.cell(i, 1, t)
        for j, (attr, extra) in enumerate([('price', ''), ('changepct', ''), ('pe', ''), ('marketcap', '/1e9'), ('high52', ''), ('low52', '')], 2):
            v.cell(i, j, f'=GOOGLEFINANCE("NASDAQ:{t}","{attr}"){extra}')
    for j in range(1, 8): v.column_dimensions[L(j)].width = 18

    s = wb.create_sheet('Estimaciones', 1)
    s.column_dimensions['A'].width = 36
    for j in range(2, 9): s.column_dimensions[L(j)].width = 14
    s['A1'] = 'Panel de estimaciones (cambia las celdas naranjas)'; s['A1'].font = H1
    s['A2'] = 'Retorno anual que buscas'; s['B2'] = sup['retorno_objetivo'] / 100; s['B2'].fill = NAR; s['B2'].number_format = '0%'
    s['C2'] = 'Precio: usar'; s['D2'] = 'en vivo'; s['D2'].fill = NAR
    s['E2'] = '(escribe "en vivo" para GOOGLEFINANCE o "sitio" para el cierre del sitio)'
    anios = sup['anios']; n = len(anios)
    col = {c: L(i + 1) for i, c in enumerate(cols)}
    r = 4
    for t in TICKERS:
        dat = lambda c: f"INDEX(Datos!${col[c]}:${col[c]},MATCH(\"{t}\",Datos!$A:$A,0))"
        s.cell(r, 1, f'{t} · {b[t]["empresa"]}').font = Font(bold=True, size=13); r += 1
        hoy = r
        pairs = [('Precio de hoy (US$)', f'=IF($D$2="en vivo",IFERROR(GOOGLEFINANCE("NASDAQ:{t}","price"),{dat("precio")}),{dat("precio")})', '0.00'),
                 ('Ventas últimos 12 meses (US$ M)', '=' + dat('ventas_udm'), '#,##0'),
                 ('Margen operativo hoy', '=' + dat('margen_ebit') + '/100', '0.0%'),
                 ('Acciones (millones)', '=' + dat('acciones_mill'), '#,##0'),
                 ('Caja neta (US$ M)', '=' + dat('caja_neta'), '#,##0'),
                 ('PER actual', '=' + dat('per_actual'), '0.0'),
                 ('Cambio de la última semana', '=' + dat('cambio_7d_pct') + '/100', '+0.0%;-0.0%')]
        for k, (lab, f, nf) in enumerate(pairs):
            s.cell(r + k, 1, lab); c = s.cell(r + k, 2, f); c.number_format = nf; c.fill = GRIS
        P_, V_, M_, A_, CN_ = (f'$B${hoy + i}' for i in range(5))
        r += len(pairs) + 1
        # resumen arriba
        s.cell(r, 1, 'Resumen de valoración 2031').font = B_
        for j, (_, nom) in enumerate(ESC): s.cell(r, 2 + j, nom).font = B_
        s.cell(r, 5, 'Ponderado').font = B_
        s.cell(r + 1, 1, 'Probabilidad (%)')
        prow = r + 1; rows_res = {}
        for k, lab in enumerate(['Precio objetivo 2031 (US$)', 'Dividendos acumulados (US$)', 'Retorno total', 'Retorno anual', 'Precio máximo de compra', 'Precio de hoy vs. ese máximo'], 2):
            s.cell(r + k, 1, lab); rows_res[lab] = r + k
        for j, (ek, _) in enumerate(ESC):
            c = s.cell(prow, 2 + j, sup['prob'][ek]); c.fill = NAR
        r += 9
        bloques = {}
        for j, (ek, nom) in enumerate(ESC):
            x = expandir(b[t], sup['empresas'][t][ek], n)
            s.cell(r, 1, f'Escenario {nom.lower()}').font = Font(bold=True, size=12)
            for i, y in enumerate(anios): s.cell(r, 2 + i, f'{y}E').font = B_
            ins = [('Crecimiento de ventas (%)', 'crec'), ('Margen operativo (%)', 'margen'), ('Impuestos (%)', 'imp'),
                   ('Cambio anual de acciones (%)', 'acc'), ('Dividendos: % de la utilidad', 'payout'), ('PER', 'per')]
            R0 = r + 1
            for k, (lab, key) in enumerate(ins):
                s.cell(R0 + k, 1, lab)
                for i in range(n):
                    c = s.cell(R0 + k, 2 + i, x[key][i]); c.fill = NAR; c.font = AZ
            g, mg, im, ac, po, pe = (R0 + k for k in range(6))
            C0 = R0 + 6
            labs = ['Ventas (US$ M)', 'Resultado operativo (US$ M)', 'Utilidad neta (US$ M)', 'Acciones (millones)', 'Utilidad por acción (US$)',
                    'Dividendo por acción (US$)', 'Precio objetivo (US$)', 'Dividendos acumulados (US$)', 'Retorno total', 'Retorno anual']
            for k, lab in enumerate(labs): s.cell(C0 + k, 1, lab)
            vr, er, ur, ar, br, dr, pr_, dar, tr, irr = (C0 + k for k in range(10))
            for i in range(n):
                cl, pl = L(2 + i), L(1 + i)
                f = {
                    vr: f'={V_ if i == 0 else pl + str(vr)}*(1+{cl}{g}/100)',
                    er: f'={cl}{vr}*{cl}{mg}/100',
                    ur: f'={cl}{er}*(1-{cl}{im}/100)',
                    ar: f'={A_ if i == 0 else pl + str(ar)}*(1+{cl}{ac}/100)',
                    br: f'={cl}{ur}/{cl}{ar}',
                    dr: f'={cl}{br}*{cl}{po}/100',
                    pr_: f'=({cl}{ur}*{cl}{pe}+{CN_})/{cl}{ar}',
                    dar: f'={cl}{dr}' if i == 0 else f'={pl}{dar}+{cl}{dr}',
                    tr: f'=({cl}{pr_}+{cl}{dar})/{P_}-1',
                    irr: f'=(1+{cl}{tr})^(1/{i + 1})-1',
                }
                fmt = {vr: '#,##0', er: '#,##0', ur: '#,##0', ar: '#,##0', br: '0.00', dr: '0.00', pr_: '#,##0.00', dar: '0.00', tr: '0.0%', irr: '0.0%'}
                for rr, ff in f.items():
                    c = s.cell(rr, 2 + i, ff); c.number_format = fmt[rr]
                    if rr in (pr_, tr, irr): c.fill = AM
            last = L(1 + n)
            bloques[ek] = (f'{last}{pr_}', f'{last}{dar}')
            r = C0 + len(labs) + 1
        prs = [f'{L(2 + j)}{prow}' for j in range(3)]
        for j, (ek, _) in enumerate(ESC):
            cl = L(2 + j); pc, dc = bloques[ek]
            s[f'{cl}{rows_res["Precio objetivo 2031 (US$)"]}'] = f'={pc}'
            s[f'{cl}{rows_res["Dividendos acumulados (US$)"]}'] = f'={dc}'
        for j in range(4):
            cl = L(2 + j)
            if j == 3:
                for lab in ('Precio objetivo 2031 (US$)', 'Dividendos acumulados (US$)'):
                    rr = rows_res[lab]
                    s[f'E{rr}'] = '=(' + '+'.join(f'{L(2 + q)}{rr}*{prs[q]}' for q in range(3)) + ')/(' + '+'.join(prs) + ')'
            rp, rd = rows_res['Precio objetivo 2031 (US$)'], rows_res['Dividendos acumulados (US$)']
            s[f'{cl}{rows_res["Retorno total"]}'] = f'=({cl}{rp}+{cl}{rd})/{P_}-1'
            s[f'{cl}{rows_res["Retorno anual"]}'] = f'=(1+{cl}{rows_res["Retorno total"]})^(1/{n})-1'
            s[f'{cl}{rows_res["Precio máximo de compra"]}'] = f'=({cl}{rp}+{cl}{rd})/(1+$B$2)^{n}'
            s[f'{cl}{rows_res["Precio de hoy vs. ese máximo"]}'] = f'={P_}/{cl}{rows_res["Precio máximo de compra"]}-1'
            for lab, nf in [('Precio objetivo 2031 (US$)', '#,##0.00'), ('Dividendos acumulados (US$)', '0.00'), ('Retorno total', '0.0%'), ('Retorno anual', '0.0%'),
                            ('Precio máximo de compra', '#,##0.00'), ('Precio de hoy vs. ese máximo', '+0%;-0%')]:
                c = s[f'{cl}{rows_res[lab]}']; c.number_format = nf; c.font = B_
        r += 1
    s.freeze_panes = 'B3'
    wb.save(os.path.join(R, 'planilla-online.xlsx'))


def construir(B, R):
    sup = json.load(open(os.path.join(B, 'estimaciones_supuestos.json')))
    b = base(B)
    ld = lambda f, d: json.load(open(os.path.join(B, f))) if os.path.exists(os.path.join(B, f)) else d
    nt = ld('noticias.json', {'noticias': {}})['noticias']
    ev = ld('eventos.json', {'resultados': {}}).get('resultados', {})
    val = ld('valoracion.json', {'valoraciones': {}}).get('valoraciones', {})
    extra = {t: {'noticias': nt.get(t, []), 'resultados': ev.get(t),
                 'curso': ({k: val[t][k] for k in ('fecha', 'precio_justo', 'precio_compra_15', 'multiplo', 'multiplo_objetivo')} if t in val else None)}
             for t in TICKERS}
    hist = json.load(open(os.path.join(B, 'historial_full.json')))['series']
    meses = {t: [[r['mes'], r['cierre']] for r in hist.get(t, [])] for t in TICKERS}
    json.dump({'generado': datetime.date.today().isoformat(), 'base': b, 'supuestos': sup, 'extra': extra, 'meses': meses},
              open(os.path.join(R, 'estimaciones.json'), 'w'), ensure_ascii=False)
    cols = _csvs(R, b, sup)
    _xlsx(R, b, sup, cols)
    return open(os.path.join(B, 'estimaciones.html')).read().replace('{URL}', URL)


if __name__ == '__main__':
    B = os.path.dirname(os.path.abspath(__file__))
    b = base(B); sup = json.load(open(os.path.join(B, 'estimaciones_supuestos.json')))
    for t in TICKERS:
        print(t, {k: b[t][k] for k in ('precio', 'margen_ebit', 'impuesto_udm', 'crec_hist', 'anios_hist', 'margen_ebit_hist', 'crec_bpa_hist', 'per_actual')})
        for k, _ in ESC:
            p = proyectar(b[t], expandir(b[t], sup['empresas'][t][k], 5), sup['anios'])[-1]
            print('   ', k, round(p['precio']), f"{p['irr']:.1f}%/año")
