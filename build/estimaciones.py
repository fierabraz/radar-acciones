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
    res = {}
    for t in TICKERS:
        o, a = of[t], precios[t]
        m = o['m']
        u = lambda k: m.get(k, [None])[-1]
        # acciones (millones) = utilidad / utilidad por acción; si falta la del UDM, la del último año
        acc = None
        for i in range(len(o['anios']) - 1, -1, -1):
            if m['bpa'][i] and m['neta'][i]:
                acc = m['neta'][i] / m['bpa'][i]; break
        v = m['ventas']
        crec_1a = (v[-2] / v[-3] - 1) * 100  # último año completo
        crec_3a = ((v[-2] / v[-5]) ** (1 / 3) - 1) * 100 if len(v) >= 5 else None
        caja, deuda = u('caja') or 0, u('deuda') or 0
        ebit = u('ebit')
        res[t] = {
            'ticker': t, 'empresa': a['empresa'],
            'precio': a['precio'], 'fecha_precio': a['fecha_precio'],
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
            'crec_ultimo_anio': round(crec_1a, 1),
            'crec_3a': None if crec_3a is None else round(crec_3a, 1),
            'ultimo_anio': o['anios'][-2], 'corte_udm': o['corte'],
        }
    return res


def proyectar(b, s, anios):
    """Misma cuenta que estimaciones.js. Devuelve filas por año y el precio final."""
    n = len(anios); filas = []
    ventas, acc = b['ventas_udm'], b['acciones_mill']
    m0 = b['margen_neto_normal']
    for i, y in enumerate(anios):
        g = s['crec_ini'] + (s['crec_fin'] - s['crec_ini']) * (i / (n - 1))
        mg = m0 + (s['margen'] - m0) * ((i + 1) / n)
        ventas *= 1 + g / 100; acc *= 1 + s['acciones'] / 100
        util = ventas * mg / 100; bpa = util / acc
        precio = (util * s['per'] + b['caja_neta']) / acc
        filas.append({'anio': y, 'crec': g, 'ventas': ventas, 'margen': mg, 'utilidad': util, 'acciones': acc, 'bpa': bpa, 'precio': precio})
    return filas


def _csvs(R, b, sup):
    cols = ['ticker', 'empresa', 'fecha_precio', 'precio', 'objetivo_analistas', 'per_actual', 'ventas_udm', 'crec_ultimo_anio', 'crec_3a',
            'ebit_udm', 'margen_ebit', 'utilidad_udm', 'margen_neto_udm', 'margen_neto_normal', 'acciones_mill', 'bpa_udm',
            'cfo_udm', 'capex_udm', 'fcf_udm', 'caja', 'deuda', 'caja_neta', 'corte_udm']
    with open(os.path.join(R, 'planilla.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(cols)
        for t in TICKERS: w.writerow([b[t][c] if b[t][c] is not None else '' for c in cols])
    with open(os.path.join(R, 'escenarios.csv'), 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['ticker', 'escenario', 'prob', 'crec_ini', 'crec_fin', 'margen', 'acciones', 'per', 'precio_2031', 'nota'])
        for t in TICKERS:
            for k, nom in ESC:
                s = sup['empresas'][t][k]
                p = proyectar(b[t], s, sup['anios'])[-1]['precio']
                w.writerow([t, nom, sup['prob'][k], s['crec_ini'], s['crec_fin'], s['margen'], s['acciones'], s['per'], round(p, 2), s['nota']])
    return cols


def _xlsx(R, b, sup, cols):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment
    from openpyxl.utils import get_column_letter as L
    NAR = PatternFill('solid', fgColor='FCE4CC'); GRIS = PatternFill('solid', fgColor='EEF1F6')
    B_ = Font(bold=True); H1 = Font(bold=True, size=14)
    wb = Workbook()
    ws = wb.active; ws.title = 'Léeme'
    txt = [
        ('Planilla online del Radar de acciones', H1), ('',),
        ('Cómo usarla',  B_),
        ('1. Sube este archivo a Google Drive y ábrelo con Google Sheets (Archivo > Importar, o doble clic en Drive).',),
        ('2. La hoja "Datos" se llena sola con =IMPORTDATA: precio del día, objetivo de analistas y cifras oficiales de los últimos 12 meses.',),
        ('   El sitio la actualiza cada día hábil después del cierre; Google vuelve a leerla cada hora aprox.',),
        ('3. La hoja "Precio en vivo" usa =GOOGLEFINANCE (con unos 20 minutos de retraso).',),
        ('4. En "Estimaciones" cambia solo las celdas naranjas: crecimiento, margen, acciones, PER y probabilidad de cada escenario.',),
        ('   Todo lo demás se recalcula: ventas y utilidad hasta 2031, precio objetivo, retorno anual y precio máximo de compra.',),
        ('5. "Escenarios del sitio" trae los supuestos de partida que usa la pestaña Estimaciones del sitio (también con IMPORTDATA).',), ('',),
        ('Qué se actualiza solo y qué no', B_),
        ('- Solo: el precio, el objetivo de los analistas y el PER actual (cada día hábil).',),
        ('- Cuando hay resultados trimestrales: ventas, utilidad, flujo de caja, caja y deuda (los actualiza Claude cuando se lo pides).',),
        ('- Nunca solo: tus estimaciones. Eso es tu trabajo de inversionista.',), ('',),
        ('Cómo se calcula', B_),
        ('Ventas: parten de los últimos 12 meses y crecen cada año; el crecimiento va en línea recta del primer año al último.',),
        ('Margen neto: parte del margen "normal" de hoy (margen operativo menos 17% de impuestos) y llega en línea recta al margen que pongas para 2031.',),
        ('Precio 2031 = (utilidad 2031 x PER + caja neta de hoy) / acciones en 2031.',),
        ('Retorno anual = (precio 2031 / precio de hoy) ^ (1/5) - 1. Precio máximo de compra = precio 2031 / (1 + retorno objetivo) ^ 5.',), ('',),
        ('Información educativa, no es asesoría financiera.', Font(italic=True, color='666666')),
    ]
    for i, t in enumerate(txt, 1):
        c = ws.cell(i, 1, t[0])
        if len(t) > 1: c.font = t[1]
    ws.column_dimensions['A'].width = 130

    d = wb.create_sheet('Datos')
    d['A1'] = f'=IMPORTDATA("{URL}planilla.csv",",","en_US")'
    d.column_dimensions['A'].width = 10
    e2 = wb.create_sheet('Escenarios del sitio')
    e2['A1'] = f'=IMPORTDATA("{URL}escenarios.csv",",","en_US")'

    v = wb.create_sheet('Precio en vivo')
    for j, h in enumerate(['Ticker', 'Precio', 'Cambio hoy %', 'PER', 'Cap. de mercado (US$ mil M)', 'Máx. 52 semanas', 'Mín. 52 semanas'], 1):
        v.cell(1, j, h).font = B_
    for i, t in enumerate(TICKERS, 2):
        v.cell(i, 1, t)
        v.cell(i, 2, f'=GOOGLEFINANCE("NASDAQ:{t}","price")')
        v.cell(i, 3, f'=GOOGLEFINANCE("NASDAQ:{t}","changepct")')
        v.cell(i, 4, f'=GOOGLEFINANCE("NASDAQ:{t}","pe")')
        v.cell(i, 5, f'=GOOGLEFINANCE("NASDAQ:{t}","marketcap")/1e9')
        v.cell(i, 6, f'=GOOGLEFINANCE("NASDAQ:{t}","high52")')
        v.cell(i, 7, f'=GOOGLEFINANCE("NASDAQ:{t}","low52")')
    for j in range(1, 8): v.column_dimensions[L(j)].width = 18

    # Estimaciones: un bloque por empresa
    s = wb.create_sheet('Estimaciones', 1)
    s.column_dimensions['A'].width = 34
    for j in range(2, 12): s.column_dimensions[L(j)].width = 13
    s['A1'] = 'Panel de estimaciones (cambia las celdas naranjas)'; s['A1'].font = H1
    s['A2'] = 'Retorno anual que buscas'; s['B2'] = sup['retorno_objetivo'] / 100; s['B2'].fill = NAR; s['B2'].number_format = '0%'
    s['C2'] = 'Precio: usar'; s['D2'] = 'en vivo'; s['D2'].fill = NAR
    s['E2'] = '(escribe "en vivo" para GOOGLEFINANCE o "sitio" para el cierre del sitio)'
    anios = sup['anios']
    col = {c: L(i + 1) for i, c in enumerate(cols)}  # columna de cada dato en la hoja Datos
    r = 4
    for t in TICKERS:
        dat = lambda c: f"INDEX(Datos!${col[c]}:${col[c]},MATCH(\"{t}\",Datos!$A:$A,0))"
        s.cell(r, 1, f'{t} · {b[t]["empresa"]}').font = Font(bold=True, size=13)
        r += 1
        # datos de hoy
        hoy = r
        pairs = [('Precio de hoy (US$)', f'=IF($D$2="en vivo",IFERROR(GOOGLEFINANCE("NASDAQ:{t}","price"),{dat("precio")}),{dat("precio")})', '0.00'),
                 ('Ventas últimos 12 meses (US$ M)', '=' + dat('ventas_udm'), '#,##0'),
                 ('Margen neto normal hoy', '=' + dat('margen_neto_normal') + '/100', '0.0%'),
                 ('Acciones (millones)', '=' + dat('acciones_mill'), '#,##0'),
                 ('Caja neta (US$ M)', '=' + dat('caja_neta'), '#,##0'),
                 ('PER actual', '=' + dat('per_actual'), '0.0'),
                 ('Ventas crecieron (último año)', '=' + dat('crec_ultimo_anio') + '/100', '0.0%')]
        for k, (lab, f, nf) in enumerate(pairs):
            s.cell(r + k, 1, lab); c = s.cell(r + k, 2, f); c.number_format = nf; c.fill = GRIS
        P_, V_, M_, A_, CN_ = (f'$B${hoy + i}' for i in range(5))
        r += len(pairs) + 1
        # supuestos
        s.cell(r, 1, 'Supuestos').font = B_
        for j, (_, nom) in enumerate(ESC): s.cell(r, 2 + j, nom).font = B_
        filas_sup = [('Probabilidad', 'prob'), ('Crecimiento ventas 2027 (%)', 'crec_ini'), ('Crecimiento ventas 2031 (%)', 'crec_fin'),
                     ('Margen neto 2031 (%)', 'margen'), ('Cambio anual de acciones (%)', 'acciones'), ('PER en 2031', 'per')]
        ref = {}
        for k, (lab, key) in enumerate(filas_sup, 1):
            s.cell(r + k, 1, lab)
            for j, (ek, _) in enumerate(ESC):
                val = sup['prob'][ek] if key == 'prob' else sup['empresas'][t][ek][key]
                c = s.cell(r + k, 2 + j, val); c.fill = NAR
                ref[(key, ek)] = f'{L(2 + j)}{r + k}'
        r += len(filas_sup) + 2
        # resultados
        s.cell(r, 1, 'Resultado').font = B_
        for j, (_, nom) in enumerate(ESC): s.cell(r, 2 + j, nom).font = B_
        s.cell(r, 5, 'Ponderado').font = B_
        res_r = r
        r += 1
        precio_row = r; s.cell(r, 1, 'Precio objetivo 2031 (US$)')
        ret_row = r + 1; s.cell(ret_row, 1, 'Retorno anual')
        compra_row = r + 2; s.cell(compra_row, 1, 'Precio máximo de compra')
        dif_row = r + 3; s.cell(dif_row, 1, 'Precio de hoy vs. ese máximo')
        r += 5
        # proyección año a año por escenario
        for j, (ek, nom) in enumerate(ESC):
            s.cell(r, 1, f'Proyección {nom.lower()}').font = B_
            for i, y in enumerate(anios): s.cell(r, 2 + i, y).font = B_
            n = len(anios)
            labels = ['Crecimiento de ventas', 'Ventas (US$ M)', 'Margen neto', 'Utilidad neta (US$ M)', 'Acciones (millones)', 'Utilidad por acción (US$)', 'Precio con ese PER (US$)']
            for k, lab in enumerate(labels, 1): s.cell(r + k, 1, lab)
            for i in range(n):
                cl, pl = L(2 + i), L(1 + i)
                gi, gf, mg, ac, pe = (ref[(x, ek)] for x in ('crec_ini', 'crec_fin', 'margen', 'acciones', 'per'))
                s[f'{cl}{r+1}'] = f'=({gi}+({gf}-{gi})*{i}/{n-1})/100'; s[f'{cl}{r+1}'].number_format = '0.0%'
                prev_v = V_ if i == 0 else f'{pl}{r+2}'
                s[f'{cl}{r+2}'] = f'={prev_v}*(1+{cl}{r+1})'; s[f'{cl}{r+2}'].number_format = '#,##0'
                s[f'{cl}{r+3}'] = f'={M_}+({mg}/100-{M_})*{i+1}/{n}'; s[f'{cl}{r+3}'].number_format = '0.0%'
                s[f'{cl}{r+4}'] = f'={cl}{r+2}*{cl}{r+3}'; s[f'{cl}{r+4}'].number_format = '#,##0'
                prev_a = A_ if i == 0 else f'{pl}{r+5}'
                s[f'{cl}{r+5}'] = f'={prev_a}*(1+{ac}/100)'; s[f'{cl}{r+5}'].number_format = '#,##0'
                s[f'{cl}{r+6}'] = f'={cl}{r+4}/{cl}{r+5}'; s[f'{cl}{r+6}'].number_format = '0.00'
                s[f'{cl}{r+7}'] = f'=({cl}{r+4}*{pe}+{CN_})/{cl}{r+5}'; s[f'{cl}{r+7}'].number_format = '#,##0.00'
            last = f'{L(1 + n)}{r+7}'
            colr = L(2 + j)
            s[f'{colr}{precio_row}'] = f'={last}'; s[f'{colr}{precio_row}'].number_format = '#,##0.00'
            s[f'{colr}{ret_row}'] = f'=({colr}{precio_row}/{P_})^(1/{n})-1'; s[f'{colr}{ret_row}'].number_format = '0.0%'
            s[f'{colr}{compra_row}'] = f'={colr}{precio_row}/(1+$B$2)^{n}'; s[f'{colr}{compra_row}'].number_format = '#,##0.00'
            s[f'{colr}{dif_row}'] = f'={P_}/{colr}{compra_row}-1'; s[f'{colr}{dif_row}'].number_format = '+0%;-0%'
            r += len(labels) + 2
        pr = [ref[('prob', ek)] for ek, _ in ESC]
        s[f'E{precio_row}'] = f'=({"+".join(f"{L(2+j)}{precio_row}*{p}" for j, p in enumerate(pr))})/({"+".join(pr)})'
        s[f'E{precio_row}'].number_format = '#,##0.00'
        s[f'E{ret_row}'] = f'=(E{precio_row}/{P_})^(1/{len(anios)})-1'; s[f'E{ret_row}'].number_format = '0.0%'
        s[f'E{compra_row}'] = f'=E{precio_row}/(1+$B$2)^{len(anios)}'; s[f'E{compra_row}'].number_format = '#,##0.00'
        s[f'E{dif_row}'] = f'={P_}/E{compra_row}-1'; s[f'E{dif_row}'].number_format = '+0%;-0%'
        for rr in range(res_r + 1, res_r + 5):
            for cc in range(2, 6): s.cell(rr, cc).font = B_
        r += 1
    s.freeze_panes = 'B3'
    wb.save(os.path.join(R, 'planilla-online.xlsx'))


def construir(B, R):
    sup = json.load(open(os.path.join(B, 'estimaciones_supuestos.json')))
    b = base(B)
    json.dump({'generado': datetime.date.today().isoformat(), 'base': b, 'supuestos': sup,
               'impuesto_normal': IMPUESTO_NORMAL}, open(os.path.join(R, 'estimaciones.json'), 'w'), ensure_ascii=False)
    cols = _csvs(R, b, sup)
    _xlsx(R, b, sup, cols)
    return open(os.path.join(B, 'estimaciones.html')).read().replace('{URL}', URL)


if __name__ == '__main__':
    B = os.path.dirname(os.path.abspath(__file__))
    b = base(B); sup = json.load(open(os.path.join(B, 'estimaciones_supuestos.json')))
    for t in TICKERS:
        print(t, {k: b[t][k] for k in ('precio', 'ventas_udm', 'margen_neto_normal', 'acciones_mill', 'caja_neta', 'per_actual', 'crec_ultimo_anio')})
        for k, _ in ESC:
            p = proyectar(b[t], sup['empresas'][t][k], sup['anios'])[-1]['precio']
            print('   ', k, round(p), f"{((p / b[t]['precio']) ** (1/5) - 1) * 100:.1f}%/año")
