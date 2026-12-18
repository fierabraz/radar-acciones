# Cómo actualizar el radar

El sitio se genera con `python3 build/build_web.py` desde la raíz del repo. Ese script lee:

- `build/acciones_full.json`: las 12 acciones analizadas (`rows`) y sus fuentes (`meta`). El sitio muestra solo las de `SELECCION` en `build_web.py` (hoy META, GOOGL, MSFT, AMZN).
- `build/historial_full.json`: precios mensuales (apertura, cierre, máximo, mínimo) por ticker, solo meses completos.

y escribe `index.html`, `acciones.json` e `historial.json` en la raíz.

## Actualización diaria (después del cierre de EE.UU.)

Para cada ticker de `SELECCION`, actualizar en `build/acciones_full.json`:

| Campo | Fuente |
|---|---|
| `precio`, `cap_mercado_miles_millones`, `cambio_1m_pct`, `cambio_6m_pct`, `rank_robinhood_top100` | https://stockscan.io/100-popular-stocks-robinhood |
| `objetivo_mediano`, `analistas_con_objetivo`, `compra`, `mantener`, `venta` | https://price-target.com/ai/ (páginas de Meta, Alphabet, Microsoft y Amazon) |
| `fecha_precio` | fecha del cierre usado (AAAA-MM-DD) |

Si un dato no está disponible, dejar el valor anterior. Si `potencial` o `riesgo` (textos) quedaron desactualizados por noticias importantes, reescribirlos en una oración corta y factual.

## Al empezar un mes nuevo

Agregar a `build/historial_full.json` el mes que acaba de terminar para cada ticker (fuente: statmuse.com, por ejemplo https://www.statmuse.com/money/ask/microsoft-monthly). Solo meses completos.

## Publicar

1. `python3 build/build_web.py`
2. Regenerar el PDF: servir la raíz (`python3 -m http.server 8765`) e imprimir `http://localhost:8765/index.html` con Chrome headless (`--print-to-pdf=radar-acciones.pdf --no-pdf-header-footer --virtual-time-budget=5000`).
3. Commit y push a `main`. GitHub Pages publica solo.

## Resultados y dividendos (`build/eventos.json`)

Una vez por semana, o cuando una fecha de resultados ya pasó: actualizar la próxima fecha de resultados de cada empresa (marcar `confirmado: true` cuando la empresa la anuncie) y el dividendo trimestral si cambió. Cambiar `actualizado` a la fecha del día.

El S&P 500 (`indice` en `build/historial_full.json`) se actualiza igual que las acciones: precio de SPY desde stockscan.io y meses completos desde statmuse.com (spy-monthly).

## Alertas (`build/alertas.json`)

Reglas para avisar a Oscar en su celular:

1. Una acción de la selección sube o baja más de `movimiento_diario_pct` % en el día.
2. El precio alcanza o supera el precio objetivo mediano de los analistas.
3. Faltan `aviso_resultados_dias` días o menos para sus resultados.
4. Si `posiciones` tiene datos de Oscar para un ticker (`{"precio_compra": 0, "stop": 0, "objetivo": 0, "acciones": 0}`): el precio toca su stop-loss o su objetivo.
