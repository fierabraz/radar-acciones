"""Precio de cierre de cada año (para los múltiplos históricos de la sección Valoración).

Fuente: statmuse.com (<empresa>-stock-price-by-year; Microsoft cierra su año fiscal en junio,
así que para MSFT se usa el cierre de junio). Los cierres de años pasados no cambian: basta
correrlo una vez al año o cuando se agregue un año a tikr_meta.json / tikr_otras.json.
Escribe build/precios_anuales.json.  Uso: python3 build/precios_anuales.py
"""
import json, os, re
from actualizar_precios import texto

ANUAL = {'META': 'meta-stock-price-by-year', 'GOOGL': 'alphabet-stock-price-by-year', 'AMZN': 'amazon-stock-price-by-year'}
B = os.path.dirname(os.path.abspath(__file__))


def anual(slug):
    t = texto(slug)
    return {y: float(c.replace(',', '')) for y, _, _, _, c in re.findall(r'(20\d\d) \$([\d,.]+) \$([\d,.]+) \$([\d,.]+) \$([\d,.]+)', t)}


def junio(y):
    t = texto(f'microsoft-stock-price-june-{y}')
    m = re.search(r'in June %d was \$([\d,.]+)' % y, t)
    return float(m[1].replace(',', '')) if m else None


def main():
    out = {'fuente': 'statmuse.com (cierre de cada año; MSFT: cierre de junio, fin de su año fiscal)', 'cierres': {}}
    for tk, slug in ANUAL.items():
        out['cierres'][tk] = {y: v for y, v in anual(slug).items() if int(y) >= 2017}
    out['cierres']['MSFT'] = {f'FY{y}': junio(y) for y in range(2017, 2027)}
    json.dump(out, open(os.path.join(B, 'precios_anuales.json'), 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(out['cierres']))


if __name__ == '__main__':
    main()
