import json, html, math, os, datetime
B=os.path.dirname(os.path.abspath(__file__)); R=os.path.dirname(B)
P=lambda *x: os.path.join(B,*x); O=lambda *x: os.path.join(R,*x)
d=json.load(open(P('acciones_full.json')))['rows']
for a in d:
    t=a['compra']+a['mantener']+a['venta']
    de=min(((a['mantener']+a['venta'])/t)/0.5,1)*100
    mv=None if a['cambio_6m_pct'] is None else min(abs(a['cambio_6m_pct'])/50,1)*100
    a['alza']=round((a['objetivo_mediano']/a['precio']-1)*100,1)
    a['pc']=round(a['compra']/t*100)
    a['rk']=round(de if mv is None else .5*mv+.5*de)
e=html.escape
pct=lambda v:'—' if v is None else ('+' if v>0 else '')+f'{v:.1f}'.replace('.',',')+'%'
money=lambda v:'$'+f'{v:,.2f}'.replace(',','X').replace('.',',').replace('X','.')
SELECCION=['META','GOOGL','MSFT','AMZN']  # elegidas por Oscar
N_TOP=len(SELECCION)
todas=len(d)
d=[a for a in d if a['ticker'] in SELECCION]
keep=[a['ticker'] for a in d]
_full=json.load(open(P('acciones_full.json')))
_full['rows']=[r for r in _full['rows'] if r['ticker'] in keep]
json.dump(_full,open(O('acciones.json'),'w'),ensure_ascii=False)
_h=json.load(open(P('historial_full.json')))
_h['series']={k:v for k,v in _h['series'].items() if k in keep}
_h['nota']='Meses completos desde enero 2025.'
json.dump(_h,open(O('historial.json'),'w'),ensure_ascii=False)
MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
_fd=datetime.date.fromisoformat(max(a['fecha_precio'] for a in d))
FECHA=f"{_fd.day} de {MESES[_fd.month-1]} de {_fd.year}"; FCORTA=f"{_fd.day} {MESES[_fd.month-1][:3]} {_fd.year}"
_hoy=datetime.datetime.now(datetime.timezone.utc).date(); HOY=f"{_hoy.day} de {MESES[_hoy.month-1]} de {_hoy.year}"
_hm=max(r['mes'] for v in _h['series'].values() for r in v); HMES=f"{MESES[int(_hm[5:])-1]} {_hm[:4]}"
top=max(d,key=lambda a:a['alza']); risk=max(d,key=lambda a:a['rk']); low=min(d,key=lambda a:a['rk']); cons=max(d,key=lambda a:a['pc'])
plat=lambda a:' '.join(p for p,c in [('rh',a['rank_robinhood_top100']),('rhi',a['robinhood_investor_index_top5']),('etoro',a['etoro_top10_mas_tenidas'])] if c)
plat=lambda a:' '.join(p for p,c in [('rh',a['rank_robinhood_top100']),('rhi',a['robinhood_investor_index_top5']),('etoro',a['etoro_top10_mas_tenidas'])] if c)
riskcls=lambda v:'bad' if v>=60 else 'mid' if v>=35 else 'ok'
risktxt=lambda v:'Alto' if v>=60 else 'Medio' if v>=35 else 'Bajo'
RC={'ok':'#12805c','mid':'#c27c0e','bad':'#c4314b'}
cls=lambda v:'' if v is None else ('ok' if v>=0 else 'bad')
ds=sorted(d,key=lambda a:-a['alza'])
_tc=json.load(open(P('tikr_control.json'))) if os.path.exists(P('tikr_control.json')) else {}
def tkobj(a):
    c=_tc.get(a['ticker'])
    if not isinstance(c,dict): return ''
    f=datetime.date.fromisoformat(c['fecha'])
    return f'<br><small class="muted" title="Objetivo de Wall Street según TIKR al {f.day} {MESES[f.month-1][:3]} {f.year}">TIKR: {money(c["objetivo"])}</small>'
# ---------- scatter ----------
W,H,ml,mr,mt,mb=700,330,54,24,16,44
ymax=max(70,math.ceil(max(a['alza'] for a in d)/10)*10+10)
x=lambda v: ml+v/100*(W-ml-mr); y=lambda v: H-mb-v/ymax*(H-mt-mb)
s=[f'<svg viewBox="0 0 {W} {H}" width="100%" role="img" aria-label="Mapa de alza esperada contra índice de riesgo" font-family="inherit" font-size="11">']
s.append(f'<rect x="{x(0)}" y="{mt}" width="{x(50)-x(0)}" height="{H-mb-mt}" fill="#12805c" fill-opacity=".05"/><rect x="{x(50)}" y="{mt}" width="{x(100)-x(50)}" height="{H-mb-mt}" fill="#c4314b" fill-opacity=".05"/>')
s.append(f'<text x="{x(2)}" y="{mt+14}" fill="#12805c" font-weight="600">Menos riesgo</text><text x="{x(98)}" y="{mt+14}" text-anchor="end" fill="#c4314b" font-weight="600">Más riesgo</text>')
for v in range(0,ymax+1,10):
    s.append(f'<line x1="{ml}" x2="{W-mr}" y1="{y(v)}" y2="{y(v)}" stroke="#e6e9f0"/><text x="{ml-8}" y="{y(v)+4}" text-anchor="end" fill="#6b7280">{v}%</text>')
for v in range(0,101,20):
    s.append(f'<text x="{x(v)}" y="{H-mb+18}" text-anchor="middle" fill="#6b7280">{v}</text>')
s.append(f'<text x="{(ml+W-mr)/2}" y="{H-6}" text-anchor="middle" fill="#374151">Índice de riesgo (0 a 100)</text>')
s.append(f'<text transform="translate(14,{(H-mb+mt)/2}) rotate(-90)" text-anchor="middle" fill="#374151">Alza esperada</text>')
for a in d:
    r=6+8*math.sqrt(a['analistas_con_objetivo']/40); c=RC[riskcls(a['rk'])]
    s.append(f'<g data-p="{plat(a)}" data-t="{a["ticker"]}"><circle cx="{x(a["rk"])}" cy="{y(a["alza"])}" r="{r:.1f}" fill="{c}" fill-opacity=".85" stroke="#fff" stroke-width="2"/><text x="{x(a["rk"])+r+5}" y="{y(a["alza"])+4}" font-weight="700" fill="#111827" font-size="12">{a["ticker"]}</text></g>')
s.append('</svg>')
scatter=''.join(s)
# ---------- table ----------
rows=''.join(f'<tr data-p="{plat(a)}" data-t="{a["ticker"]}"><td><span class="tk">{a["ticker"]}</span> {e(a["empresa"])}</td><td>{money(a["precio"])}</td><td>{money(a["objetivo_mediano"])}{tkobj(a)}</td><td class="{cls(a["alza"])} b">{pct(a["alza"])}</td><td>{a["pc"]}%</td><td class="{cls(a["cambio_1m_pct"])}">{pct(a["cambio_1m_pct"])}</td><td class="{cls(a["cambio_6m_pct"])}">{pct(a["cambio_6m_pct"])}</td><td><span class="pill {riskcls(a["rk"])}">{risktxt(a["rk"])} · {a["rk"]}</span></td></tr>' for a in ds)
# ---------- company cards ----------
def tags(a):
    t=[a['sector']]
    if a['rank_robinhood_top100']: t.append(f'Robinhood #{a["rank_robinhood_top100"]}')
    if a['robinhood_investor_index_top5']: t.append('Robinhood Index top 5')
    if a['etoro_top10_mas_tenidas']: t.append('eToro top 10')
    return ''.join(f'<span class="tag">{e(x)}</span>' for x in t)
_nt=json.load(open(P('noticias.json'))) if os.path.exists(P('noticias.json')) else {'noticias':{}}
def noticias(a):
    l=_nt['noticias'].get(a['ticker'],[])[:3]
    if not l: return ''
    fc=lambda s:f"{int(s[8:])} {MESES[int(s[5:7])-1][:3]}"
    li=''.join(f'<li><span class="muted">{fc(n["fecha"])} · {e(n["fuente"])}</span> <a href="{e(n["url"])}" target="_blank" rel="noopener">{e(n["titulo"])}</a></li>' for n in l)
    return f'<div class="news"><b>Noticias recientes</b><ul>{li}</ul></div>'
_vl=json.load(open(P('valoracion.json')))['valoraciones'] if os.path.exists(P('valoracion.json')) else {}
def valoracion(a):
    v=_vl.get(a['ticker'])
    if not v: return ''
    pr=a['precio']; pj=v['precio_justo']; a1=min(pj); af=max(pj)
    n=int(af)-int(_fd.year)
    cagr=((pj[af]/pr)**(1/n)-1)*100 if n>0 else None
    dj=(pj[a1]/pr-1)*100; dc=(v['precio_compra_15']/pr-1)*100
    est='ok' if pr<=v['precio_compra_15'] else 'mid' if pr<=pj[a1] else 'bad'
    msg={'ok':f'Bajo el precio de compra: a {money(pr)} la planilla espera más de 15% al año.','mid':'Sobre el precio de compra, pero bajo el precio justo: margen de seguridad chico.','bad':'Sobre el precio justo de la planilla: está cara según tus supuestos.'}[est]
    fv=datetime.date.fromisoformat(v['fecha']); fvt=f"{fv.day} {MESES[fv.month-1][:3]} {fv.year}"
    li=lambda l:''.join(f'<li>{e(x)}</li>' for x in l)
    return f'''<details class="val"><summary><b>Tu valoración</b> <span class="pill {est}">{ {"ok":"Precio atractivo","mid":"Precio justo","bad":"Cara"}[est] }</span></summary>
<div class="stats"><div><span>Precio justo {a1}</span><b>{money(pj[a1])}</b><small class="{cls(dj)}">{pct(dj)}</small></div><div><span>Comprar bajo (15%/año)</span><b>{money(v['precio_compra_15'])}</b><small class="{cls(dc)}">{pct(dc)}</small></div><div><span>Retorno anual a {af}</span><b class="{cls(cagr)}">{pct(cagr)}</b><small>a {money(pj[af])}</small></div></div>
<p>{e(msg)} Múltiplo usado: {e(v['multiplo'])} de {v['multiplo_objetivo']}x (su mediana 2017–2026 es {str(v['multiplo_mediana_hist']).replace('.',',')}x). {e(v['razon_multiplo'])} Con los otros múltiplos el precio justo {a1} va de {money(v['rango_2027'][0])} a {money(v['rango_2027'][1])}.</p>
<b>Supuestos</b><ul>{li(v['supuestos'])}</ul>
<b>A vigilar</b><ul>{li(v['alertas'])}</ul>
<p class="muted">Tu planilla del {fvt} (precio de entonces {money(v['precio_planilla'])}). Las distancias se recalculan con el precio de hoy.</p></details>'''
def card(a):
    tot=a['compra']+a['mantener']+a['venta']
    w=lambda n: f'{n/tot*100:.1f}%'
    return f'''<article class="card co" data-p="{plat(a)}" data-t="{a["ticker"]}">
<h3><span class="tk big">{a["ticker"]}</span> {e(a["empresa"])}</h3>
<div class="tags">{tags(a)}</div>
<div class="stats"><div><span>Precio</span><b>{money(a["precio"])}</b></div><div><span>Objetivo</span><b>{money(a["objetivo_mediano"])}</b>{tkobj(a)}</div><div><span>Alza</span><b class="{cls(a["alza"])}">{pct(a["alza"])}</b></div></div>
<div class="meter"><div class="ml"><span>Analistas</span><span>{a["compra"]} comprar · {a["mantener"]} mantener · {a["venta"]} vender</span></div><div class="bar3"><i class="g" style="width:{w(a["compra"])}"></i><i class="y" style="width:{w(a["mantener"])}"></i><i class="r" style="width:{w(a["venta"])}"></i></div></div>
<div class="meter"><div class="ml"><span>Índice de riesgo</span><span class="{riskcls(a["rk"])}">{risktxt(a["rk"])} · {a["rk"]}/100</span></div><div class="track"><i style="width:{a["rk"]}%;background:{RC[riskcls(a["rk"])]}"></i></div></div>
<div class="pr up"><b>Potencial</b><p>{e(a["potencial"])}</p></div>
<div class="pr down"><b>Riesgo</b><p>{e(a["riesgo"])}</p></div>
{valoracion(a)}
{noticias(a)}
</article>'''
cards=''.join(card(a) for a in ds)
css=open(P('web.css')).read()
extra=open(P('extra.html')).read()
senal=open(P('senal.html')).read()
proy=open(P('proy.html')).read()
import sys; sys.path.insert(0,B); from seccion_tikr import construir as _tikr
MOSTRAR_TIKR=False  # Oscar (21 dic 2026): quitar las 4 pestañas «TIKR vs <empresa>»; True las vuelve a mostrar
tikr,tikr_nav=_tikr(B,R) if MOSTRAR_TIKR else ('','')
from estimaciones import construir as _estim
estim=_estim(B,R)
PLANILLA_ID='16TX0S7OLB8HNtAp_a4zZzIB4aX1b_EoemmpncxC7kj8'  # planilla de Google de Oscar (21 dic 2026)
planilla=open(P('planilla.html')).read().replace('{SHEET}',PLANILLA_ID)
import shutil
yt=open(P('youtubers.html')).read()  # Oscar (21 dic 2026): estimaciones de youtubers vs. su panel, al lado de Resultados
for _f in ['eventos.json','anterior.json','youtubers.json']:
    if os.path.exists(P(_f)): shutil.copy(P(_f),O(_f))
_m=json.load(open(P('mercado.json'))) if os.path.exists(P('mercado.json')) else {}
TC=round(_m.get('usd_clp',1016)); _tf=datetime.date.fromisoformat(_m.get('fecha_usd_clp','2026-12-15'))
TCF=f"{_tf.day} {MESES[_tf.month-1][:3]} {_tf.year}"
TCTXT=f"{TC:,}".replace(',','.')
MOSTRAR_MOVER=False  # Oscar (21 dic 2026): ocultar la pestaña Mover % por ahora; True la vuelve a mostrar
rot=open(P('rotacion.html')).read().replace('{TC}',str(TC)) if MOSTRAR_MOVER else ''
tools=open(P('tools_web.html')).read().replace('{FCORTA}',FCORTA).replace('value="1016"',f'value="{TC}"').replace('El tipo de cambio de referencia es aprox. al 15 dic 2026; cámbialo por el de tu app.',f'El tipo de cambio viene del dólar al cierre del {TCF} (${TCTXT} CLP) y se actualiza solo; cámbialo por el de tu app si es distinto.')
hist=open(P('hist.html')).read().replace('{FCORTA}',FCORTA).replace('{HMES}',HMES).replace('<section id="historial" class="tools">','<section id="historial" class="tab tools" data-tab>').replace('<h2 class="pb">Historial por mes</h2>','<div class="head"><h2>Historial por mes</h2></div><div class="card">',1).replace('</section>','</div></section>')
apr=open(P('aprende.html')).read().replace('<section id="aprende" class="tools">','<section id="aprende" class="tab" data-tab>').replace('<h2 class="pb">Aprende: conceptos clave</h2>','<div class="head"><h2>Aprende</h2><p>Conceptos clave para usar la calculadora y entender las órdenes de las apps de inversión.</p></div><div class="card">',1).replace('<p class="warn">Lo básico para usar la calculadora y entender las órdenes que ofrecen las apps de inversión.</p>','')
apr=apr.replace('</section>','</div>'+f'''<div class="card"><h3>Metodología y fuentes</h3>
<p><b>Alza:</b> precio objetivo mediano de los analistas (últimos 3 meses) dividido entre el precio actual, menos 1.</p>
<p><b>Índice de riesgo (0 a 100):</b> la mitad es el movimiento de los últimos 6 meses (50% o más, hacia arriba o abajo, cuenta como máximo) y la otra mitad el desacuerdo de los analistas (si la mitad o más no recomienda comprar, cuenta como máximo).</p>
<p class="muted">Fuentes: precios, cambios a 1 y 6 meses y dólar de statmuse.com (cierre {FCORTA}); ranking de popularidad de stockscan.io (Robinhood Top 100); objetivos y recomendaciones de price-target.com ({FCORTA}); Robinhood Investor Index citado por The Motley Fool (7 dic 2026); 10 más tenidas en eToro al cierre del 2T 2026; historial mensual de statmuse.com. Los textos de potencial y riesgo son un resumen de Claude a partir de esas fuentes.</p></div></section>''')
# Oscar (21 dic 2026): apagar Comprar, Vender, Mi cartera, Historial y Aprende. Siguen en la página (ocultas)
# para que el resto del código funcione; sacar un id de OCULTAS la vuelve a mostrar.
OCULTAS={'comprar','vender','cartera','historial','aprende'}
NAV=[('resumen','Resumen'),('comprar-ahora','Qué comprar'),('empresas','Empresas'),('comprar','Comprar'),('vender','Vender'),('cartera','Mi cartera'),('historial','Historial'),('proyeccion','Proyección'),('estimaciones','Estimaciones'),('planilla','Mi planilla'),('simulador','Simulador')]+([('rotacion','Mover %')] if MOSTRAR_MOVER else [])+[('eventos','Resultados'),('youtubers','Youtubers')]
nav=''.join(f'<a href="#{i}">{t}</a>' for i,t in NAV if i not in OCULTAS)+tikr_nav+('' if 'aprende' in OCULTAS else '<a href="#aprende">Aprende</a>')
page=f'''<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Radar de acciones: potencial y riesgo</title><style>{css}</style></head><body>
<header class="top"><div class="in"><a class="brand" href="#resumen"><span class="logo">◎</span> Radar de acciones</a>
<nav id="nav">{nav}</nav></div></header>
<main class="wrap">
<section id="resumen" class="tab" data-tab>
<div class="hero"><h1>Meta, Alphabet, Microsoft y Amazon</h1>
<p class="lede">Cuatro gigantes tecnológicos entre las acciones más seguidas en Robinhood y eToro. Según los analistas, <b>{e(top["empresa"])}</b> tiene el mayor potencial de alza y <b>{e(risk["empresa"])}</b> el riesgo más alto de las cuatro.</p>
<p class="note">Precios al cierre del {FECHA} · Dólar ${TCTXT} CLP ({TCF}) · Información educativa, no es asesoría financiera</p></div>
<div class="card" id="cambios"></div>
<div class="filter"><label for="f">Ver</label><select id="f"><option value="">Las {N_TOP} empresas</option><option value="rh">Robinhood: Top 100 más populares</option><option value="rhi">Robinhood: Investor Index top 5</option><option value="etoro">eToro: 10 más tenidas</option><option value="fav">★ Mis favoritas</option></select><a class="btn ghost" href="radar-acciones.pdf">Descargar PDF</a></div>
<div class="kpis">
<div class="card kpi"><span>Mayor potencial</span><b class="ok">{pct(top["alza"])}</b><small>{e(top["empresa"])} ({top["ticker"]})</small></div>
<div class="card kpi"><span>Mayor consenso de compra</span><b>{cons["pc"]}%</b><small>{e(cons["empresa"])} ({cons["ticker"]})</small></div>
<div class="card kpi"><span>Menor riesgo</span><b class="ok">{low["rk"]}<em>/100</em></b><small>{e(low["empresa"])} ({low["ticker"]})</small></div>
<div class="card kpi"><span>Mayor riesgo</span><b class="bad">{risk["rk"]}<em>/100</em></b><small>{e(risk["empresa"])} ({risk["ticker"]})</small></div>
</div>
<div class="card"><h3>Mapa de potencial vs. riesgo</h3><p class="muted">Lo ideal está arriba a la izquierda: más alza esperada con menos riesgo. El tamaño del punto indica cuántos analistas la siguen y el color, su nivel de riesgo.</p>{scatter}</div>
<div class="card"><h3>Comparativa</h3><div class="tw"><table><thead><tr><th>Empresa</th><th>Precio</th><th>Objetivo</th><th>Alza</th><th>Compra</th><th>1 mes</th><th>6 meses</th><th>Riesgo</th></tr></thead><tbody>{rows}</tbody></table></div></div>
</section>
{senal}
<section id="empresas" class="tab" data-tab><div class="head"><h2>Empresas</h2><p>Potencial y riesgo de cada una. Marca con ★ tus favoritas para filtrarlas en el Resumen.</p></div>
<div class="cards">{cards}</div></section>
{tools}
{hist}
{proy}
{estim}
{planilla}
{extra}
{yt}
{rot}
{tikr}
{apr}
<footer class="foot">Actualizado el {HOY} · Información educativa, no es asesoría financiera.</footer>
</main>
<script>
window.rxFav=()=>{{try{{return JSON.parse(localStorage.getItem('radar-favoritas'))||[]}}catch(e){{return []}}}};
window.rxFiltrar=()=>{{const v=document.getElementById('f').value,fav=window.rxFav();document.querySelectorAll('[data-p]').forEach(n=>n.classList.toggle('hide',v==='fav'?!fav.includes(n.dataset.t):(!!v&&!n.dataset.p.split(' ').includes(v))))}};
document.getElementById('f').addEventListener('change',window.rxFiltrar);
(()=>{{const tabs=[...document.querySelectorAll('[data-tab]')],links=[...document.querySelectorAll('#nav a')];
const show=()=>{{const id=(location.hash||'#resumen').slice(1);const t=tabs.find(x=>x.id===id)||tabs[0];tabs.forEach(x=>x.classList.toggle('on',x===t));links.forEach(l=>l.classList.toggle('on',l.getAttribute('href')==='#'+t.id));window.dispatchEvent(new Event('resize'));}};
window.addEventListener('hashchange',()=>{{show();window.scrollTo(0,0)}});show();}})();
</script>
<script src="app.js"></script><script src="hist.js"></script><script src="extra.js"></script>{'<script src="rotacion.js"></script>' if MOSTRAR_MOVER else ''}<script src="estimaciones.js"></script><script src="youtubers.js"></script>
</body></html>'''
import re
for _id in OCULTAS:
    page,_n=re.subn(r'<section id="'+_id+r'" class="([^"]*)" data-tab>',r'<section id="'+_id+r'" class="\1" hidden>',page)
    assert _n==1,_id
page=page.replace('</style>','[hidden]{display:none!important}</style>',1).replace('<body>','<body data-ocultas="'+' '.join(sorted(OCULTAS))+'">',1)
open(O('index.html'),'w').write(page)
