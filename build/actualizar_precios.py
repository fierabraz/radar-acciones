"""Actualiza precios, cambios 1M/6M, dólar e historial mensual desde statmuse.com.

Uso: python3 build/actualizar_precios.py
- Antes de cambiar precios guarda los valores actuales en build/anterior.json
  (para la franja "Qué cambió").
- Si una página no responde o no trae datos más nuevos, deja el valor anterior.
"""
import datetime, html, json, os, re, sys, urllib.request

B = os.path.dirname(os.path.abspath(__file__))
P = lambda *x: os.path.join(B, *x)

SLUG = {'META': 'meta', 'GOOGL': 'alphabet', 'MSFT': 'microsoft', 'AMZN': 'amazon', 'SPY': 'spy'}
# Página mensual de cada ticker (google-monthly es GOOG, no GOOGL)
MENSUAL = {'META': 'meta-monthly', 'GOOGL': 'alphabet-stock-price-by-month', 'MSFT': 'microsoft-stock-price-by-month',
           'AMZN': 'amazon-monthly', 'SPY': 'spy-monthly'}
MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
HOY = datetime.date.today()


def texto(slug):
    req = urllib.request.Request('https://www.statmuse.com/money/ask/' + slug, headers={'User-Agent': 'Mozilla/5.0'})
    s = urllib.request.urlopen(req, timeout=40).read().decode('utf-8', 'replace')
    s = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    return html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s)))


def fecha_sin_anio(mes, dia):
    m = MESES_EN.index(mes) + 1
    y = HOY.year if m <= HOY.month else HOY.year - 1
    return datetime.date(y, m, int(dia))


def cierre_y_cambio(slug):
    """'... closed at $712.46 on December 18, up 14.1% since November 19, 2026.'"""
    t = texto(slug)
    m = re.search(r'closed at \$([\d,.]+) on (\w+) (\d+), (up|down) ([\d.]+)% since', t)
    if not m:
        return None
    v = float(m[5]) * (1 if m[4] == 'up' else -1)
    return float(m[1].replace(',', '')), fecha_sin_anio(m[2], m[3]), v


def leer(tk):
    try:
        a = cierre_y_cambio(SLUG[tk] + '-stock-price-last-30-days')
        b = cierre_y_cambio(SLUG[tk] + '-stock-price-last-6-months')
        try:
            w = cierre_y_cambio(SLUG[tk] + '-stock-price-last-7-days')
        except Exception:
            w = None
    except Exception as e:
        print(tk, 'sin respuesta:', e)
        return None
    if not a:
        return None
    return {'precio': a[0], 'fecha': a[1], 'c1m': a[2], 'c6m': b[2] if b and b[1] == a[1] else None,
            'c7d': w[2] if w and w[1] == a[1] else None}


def meses(tk):
    t = texto(MENSUAL[tk])
    out = {}
    for m in re.finditer(r'(' + '|'.join(MESES_EN) + r') (\d{4}) \$?([\d,.]+) \$?([\d,.]+) \$?([\d,.]+) \$?([\d,.]+)', t):
        k = f'{m[2]}-{MESES_EN.index(m[1]) + 1:02d}'
        f = lambda x: float(x.replace(',', ''))
        out.setdefault(k, {'mes': k, 'apertura': f(m[3]), 'cierre': f(m[6]), 'maximo': f(m[4]), 'minimo': f(m[5])})
    return out


def dolar():
    t = texto('usd-to-clp')
    m = re.search(r'closed at CLP ([\d,.]+) on (\w+) (\d+)', t)
    return (float(m[1].replace(',', '')), fecha_sin_anio(m[2], m[3])) if m else None


def main():
    SELECCION = json.loads(re.search(r'SELECCION=(\[.*?\])', open(P('build_web.py')).read())[1].replace("'", '"'))
    fa = P('acciones_full.json'); full = json.load(open(fa))
    fh = P('historial_full.json'); hist = json.load(open(fh))
    rows = {r['ticker']: r for r in full['rows'] if r['ticker'] in SELECCION}
    cambios = []
    datos = {tk: leer(tk) for tk in SELECCION}
    nuevos = {tk: d for tk, d in datos.items() if d and d['fecha'].isoformat() > rows[tk]['fecha_precio']}
    if nuevos:
        # foto de antes para "Qué cambió"
        campos = ['precio', 'fecha_precio', 'objetivo_mediano', 'compra', 'mantener', 'venta', 'cambio_1m_pct', 'cambio_6m_pct']
        json.dump({'rows': [{'ticker': tk, **{c: rows[tk][c] for c in campos}} for tk in SELECCION]},
                  open(P('anterior.json'), 'w'), ensure_ascii=False, indent=1)
    for tk, d in nuevos.items():
        r = rows[tk]
        r['cap_mercado_miles_millones'] = round(r['cap_mercado_miles_millones'] * d['precio'] / r['precio'])
        r['precio'] = d['precio']; r['fecha_precio'] = d['fecha'].isoformat()
        r['cambio_1m_pct'] = d['c1m']
        if d['c6m'] is not None:
            r['cambio_6m_pct'] = d['c6m']
        r['cambio_7d_pct'] = d['c7d']  # para las alertas de la semana en Estimaciones
        r['fuente_precio'] = 'statmuse.com'
        cambios.append(f"{tk} {d['precio']} ({d['fecha']})")
    spy = leer('SPY')
    if spy and spy['fecha'].isoformat() > hist['indice']['fecha_precio']:
        hist['indice'].update(precio=spy['precio'], fecha_precio=spy['fecha'].isoformat(), fuente_precio='statmuse.com')
        cambios.append(f"SPY {spy['precio']}")
    # meses completos que falten
    ultimo_completo = (HOY.replace(day=1) - datetime.timedelta(days=1)).strftime('%Y-%m')
    for tk in SELECCION + ['SPY']:
        serie = hist['indice']['serie'] if tk == 'SPY' else hist['series'][tk]
        if serie[-1]['mes'] >= ultimo_completo:
            continue
        try:
            mm = meses(tk)
        except Exception as e:
            print(tk, 'historial sin respuesta:', e); continue
        for k in sorted(mm):
            if serie[-1]['mes'] < k <= ultimo_completo:
                serie.append(mm[k]); cambios.append(f'{tk} mes {k}')
    # dólar
    fm = P('mercado.json')
    merc = json.load(open(fm)) if os.path.exists(fm) else {}
    try:
        dl = dolar()
    except Exception as e:
        dl = None; print('dólar sin respuesta:', e)
    if dl and dl[1].isoformat() > merc.get('fecha_usd_clp', ''):
        merc.update(usd_clp=dl[0], fecha_usd_clp=dl[1].isoformat(), fuente='statmuse.com (USD/CLP al cierre)')
        json.dump(merc, open(fm, 'w'), ensure_ascii=False, indent=1)
        cambios.append(f'USD/CLP {dl[0]}')
    if cambios:
        json.dump(full, open(fa, 'w'), ensure_ascii=False, indent=1)
        json.dump(hist, open(fh, 'w'), ensure_ascii=False)
    print('Cambios:', ', '.join(cambios) if cambios else 'ninguno')


if __name__ == '__main__':
    main()
