# Cómo actualizar el radar

El sitio se genera con `python3 build/build_web.py` desde la raíz del repo. Ese script lee:

- `build/acciones_full.json`: las 12 acciones analizadas (`rows`) y sus fuentes (`meta`). El sitio muestra solo las de `SELECCION` en `build_web.py` (hoy META, GOOGL, MSFT, AMZN).
- `build/historial_full.json`: precios mensuales (apertura, cierre, máximo, mínimo) por ticker, solo meses completos.

y escribe `index.html`, `acciones.json` e `historial.json` en la raíz.

## Actualización diaria (después del cierre de EE.UU.)

1. `python3 build/actualizar_precios.py` (lee statmuse.com, que responde a descargas directas):
   - `precio`, `fecha_precio`, `cambio_1m_pct` (últimos 30 días) y `cambio_6m_pct` de cada ticker de `SELECCION`; `cap_mercado_miles_millones` se ajusta en proporción al precio.
   - Precio del S&P 500 (SPY) en `historial_full.json`.
   - Meses completos que falten en `historial_full.json` (selección y SPY).
   - Dólar en pesos (`build/mercado.json`), que usa la calculadora.
   - Antes de cambiar precios guarda la foto anterior en `build/anterior.json` para la franja "Qué cambió".
   - Si una página no responde o no trae un cierre más nuevo, deja el valor anterior. Imprime la lista de cambios ("ninguno" si no hubo).
2. Objetivo mediano y recomendaciones (`objetivo_mediano`, `analistas_con_objetivo`, `compra`, `mantener`, `venta`) desde https://price-target.com/ai/ con WebFetch (curl recibe el bloqueo de Cloudflare). Solo cambiarlos si la página muestra el precio del mismo cierre que `fecha_precio` (si trae un precio distinto, es una copia vieja).
3. `rank_robinhood_top100` desde https://stockscan.io/100-popular-stocks-robinhood con WebFetch, solo si la página trae precios del mismo cierre.
4. Noticias (`build/noticias.json`): 2 a 4 titulares por empresa, priorizando los de los últimos 7 días que puedan mover el precio (resultados, demandas, multas, regulación, cambios de directivos, alzas o bajas fuertes, rebajas de recomendación). Buscar también noticias negativas, no solo las del día. WebSearch + WebFetch para confirmar fecha. Cada uno: `fecha`, `hora` opcional (ISO con zona, p. ej. `2026-12-17T15:30:00-05:00`, si la fuente la da; la pestaña Youtubers la muestra en «Últimas noticias»), `titulo` (una oración factual en español, sin recomendaciones), `fuente`, `url` e `impacto` (`positivo`, `negativo` o `neutro` para el precio). Las alertas de la pestaña Estimaciones usan las negativas de los últimos 7 días. Cambiar `actualizado`.
5. Si `potencial` o `riesgo` (textos) citan cifras que cambiaron (por ejemplo "cayó 24% en 6 meses"), corregirlas.

## Publicar

1. `python3 build/build_web.py`
2. Regenerar el PDF: servir la raíz (`python3 -m http.server 8765`) e imprimir `http://localhost:8765/index.html` con Chrome headless (`--print-to-pdf=radar-acciones.pdf --no-pdf-header-footer --virtual-time-budget=5000`).
3. Commit y push a `main`. GitHub Pages publica solo.

## Resultados y dividendos (`build/eventos.json`)

Una vez por semana, o cuando una fecha de resultados ya pasó: actualizar la próxima fecha de resultados de cada empresa (marcar `confirmado: true` cuando la empresa la anuncie) y el dividendo trimestral si cambió. Cambiar `actualizado` a la fecha del día.

El S&P 500 (`indice` en `build/historial_full.json`) lo actualiza `actualizar_precios.py`.

## Alertas (`build/alertas.json`)

Reglas para avisar a Oscar en su celular:

1. Una acción de la selección sube o baja más de `movimiento_diario_pct` % en el día.
2. El precio alcanza o supera el precio objetivo mediano de los analistas.
3. Faltan `aviso_resultados_dias` días o menos para sus resultados.
4. Si `posiciones` tiene datos de Oscar (él puede generarlos en Mi cartera con "Generar texto para alertas") para un ticker (`{"precio_compra": 0, "stop": 0, "objetivo": 0, "acciones": 0}`): el precio toca su stop-loss o su objetivo.

## Valoraciones propias (`build/valoracion.json`)

Cuando Oscar sube una planilla de valoración (Excel por múltiplos), se resumen sus resultados por ticker: `precio_justo` por año, `precio_compra_15` (precio máximo para ganar 15% al año), `rango_2027`, múltiplo usado, supuestos y alertas. La tarjeta de la empresa muestra "Tu valoración" y recalcula las distancias con el precio del día; no hay que tocarla en la actualización diaria.

## Pestañas TIKR vs Meta / Alphabet / Microsoft / Amazon

Datos en `build/tikr_meta.json` (Meta: investor.atmeta.com vs. TIKR) y `build/tikr_otras.json` (Alphabet, Microsoft y Amazon: 10-K/10-Q de la SEC y comunicados de resultados vs. TIKR en vivo). `build/seccion_tikr.py` (apagado: MOSTRAR_TIKR=False en build_web.py desde el 21 dic 2026) arma una pestaña por empresa (#tikr, #tikr-googl, #tikr-msft, #tikr-amzn), cada una con su Excel descargable `tikr_vs_<ticker>.xlsx` (build/excel_tikr.py: resumen de errores + cifras clave y las que no coinciden + estado de resultados completo de TIKR desde `build/tikr_is_full.json`, por ticker) y `tikr_vs_meta.csv` con columna `empresa` (para la planilla de Google con `=IMPORTDATA`). No se actualiza sola: cuando Meta publique un trimestre nuevo hay que rehacer el JSON.

## Control con TIKR

`build/tikr_control.json` guarda el objetivo de Wall Street de TIKR (por ticker) que se muestra bajo el objetivo en la tabla y la tarjeta. Lo actualiza Claude a mano con la sesión de TIKR de Oscar; la tarea diaria no lo toca.

## Panel de estimaciones y planilla online

`build/estimaciones.py` (lo llama `build_web.py`) arma la pestaña Estimaciones y escribe en la raíz `estimaciones.json`, `planilla.csv`, `escenarios.csv` y `planilla-online.xlsx`. Los datos de hoy salen de `acciones_full.json` (precio y objetivo, cambian cada día) y de `tikr_meta.json` / `tikr_otras.json` (cifras oficiales de los últimos 12 meses: cambian solo cuando se rehacen esos JSON tras un trimestre nuevo). Los supuestos de partida de cada escenario están en `build/estimaciones_supuestos.json` y son a mano: no los cambia la tarea diaria. El modelo es año a año (como TIKR): crecimiento de ventas, margen operativo, impuestos, cambio de acciones, % de dividendos y PER por año; la sección Cash Flow agrega CapEx de mantenimiento / ventas y P/FCF por año (FCF del dueño = EBITDA − impuestos − CapEx de mantenimiento; EBITDA usa la depreciación / ventas de los últimos 12 meses) y la sección Valoración (como la hoja del curso) usa cinco múltiplos (PER ex cash, EV/FCF, EV/OCF, EV/EBITDA, EV/EBIT) con objetivo por escenario y un múltiplo sugerido por empresa ("Valorar por"; por defecto el promedio de los cinco, META = EV/OCF como su planilla). Los múltiplos históricos usan `build/precios_anuales.json` (cierre de cada año, statmuse): correr `python3 build/precios_anuales.py` una vez al año o al agregar un año a los tikr_*.json; el veredicto "¿Compro hoy?" usa el retorno anual ponderado y baja un nivel con alertas de la semana (noticias con `impacto: negativo` de los últimos 7 días, `cambio_7d_pct` ≤ −5 o resultados en ≤7 días). No cambiar el orden de las columnas de `planilla.csv`: la planilla de Google de Oscar las lee por posición (agregar columnas nuevas al final). La planilla de Google lee `planilla.csv` con `=IMPORTDATA(url; ","; "en_US")`, así que basta con publicar el sitio para que se actualice.

## Youtubers (`build/youtubers.json`)

Pestaña que compara lo que dicen los canales que sigue Oscar (Invertir desde Cero y Arte de Invertir; Oscar pidió solo esos) con su panel de Estimaciones, sin cambiar nada de la planilla. En cada actualización diaria:

1. `python3 build/youtubers_rss.py`: lee el feed RSS de cada canal (`canales[].channel_id`) y agrega los videos nuevos como `pendiente`, con título, fecha y descripción. Imprime los nuevos o «ninguno».
2. Por cada video nuevo:
   - Si no habla de acciones ni de META, GOOGL, MSFT o AMZN (videos cortos de finanzas personales, por ejemplo): `estado: "omitido"` y un `motivo` de una línea.
   - Si habla de acciones: escribir `resumen`, `mercado` (2–4 puntos de su visión del mercado), `opiniones` por ticker (`postura`, `precio_objetivo` y `anio_objetivo` si los da, `per`, `crec_bpa`, `crec_ventas`, `margen`, `cita` corta en español), `fuentes` (enlaces a lo que comenta el video) y `aviso` con de dónde salen los datos. Leer primero la transcripción con `python3 build/youtubers_transcript.py <id>` (Supadata; deja el texto en /tmp/transcripciones, no se sube al repo) y anotar el minuto de cada dato (`minuto` y `seg`). YouTube bloquea la lectura directa desde la nube («no eres un bot»). Si Supadata falla (sin clave o sin créditos: 100 al mes gratis), usar la descripción del feed y las noticias o informes que el video comenta (WebSearch + WebFetch), y decirlo en `aviso`. Si el video no da precio objetivo pero sí utilidad por acción futura y PER, se puede poner `precio_objetivo` = BPA × PER con `calculo: true` y explicarlo en `cita`. No inventar posturas ni precios: si no se sabe, dejarlos vacíos. Luego `estado: "listo"`.
3. Publicar como siempre (`build_web.py` copia `youtubers.json` a la raíz). La parte «Últimas noticias» junta los videos (con su hora de publicación del feed, `publicado`) y las noticias de `build/noticias.json`, en hora de Chile.
