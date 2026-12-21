#!/usr/bin/env python3
"""Revisa el feed RSS de cada canal de build/youtubers.json y agrega los videos nuevos como «pendiente».

Uso: python3 build/youtubers_rss.py
Imprime los videos nuevos (o «ninguno»). Después, Claude resume cada uno (ver ACTUALIZAR.md, sección Youtubers)
y lo pasa a estado «listo». El feed trae título, fecha y descripción, no lo que se dice en el video.
"""
import html, json, os, re, urllib.request, datetime

B = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(B, 'youtubers.json')
FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id='

def leer(cid):
    with urllib.request.urlopen(FEED + cid, timeout=30) as r:
        x = r.read().decode('utf-8')
    out = []
    for e in re.findall(r'<entry>(.*?)</entry>', x, re.S):
        g = lambda p: (re.search(p, e, re.S) or [None, ''])[1]
        desc = html.unescape(g(r'<media:description>(.*?)</media:description>'))
        # solo el texto del video, antes de los enlaces y redes del canal
        desc = re.split(r'\n\s*\n.*?(?:►|👇|https?://)', desc, maxsplit=1)[0].strip()
        out.append({'id': g(r'<yt:videoId>(.*?)<'), 'titulo': html.unescape(g(r'<title>(.*?)</title>')),
                    'fecha': g(r'<published>(.*?)<')[:10], 'publicado': g(r'<published>(.*?)<'), 'descripcion': desc[:800]})
    return out

def main():
    d = json.load(open(F))
    conocidos = {v['id'] for v in d['videos']}
    nuevos = []
    for c in d['canales']:
        try:
            vids = leer(c['channel_id'])
        except Exception as e:
            print(f"{c['nombre']}: no se pudo leer el feed ({e})"); continue
        # el feed trae los 15 últimos; solo los posteriores al primer video seguido de ese canal
        desde = c.get('desde', '')
        for v in vids:
            for k in d['videos']:
                if k['id'] == v['id']: k['publicado'] = v['publicado']
            if v['id'] in conocidos or v['fecha'] < desde:
                continue
            nuevos.append({'id': v['id'], 'canal': c['nombre'], 'titulo': v['titulo'], 'fecha': v['fecha'], 'publicado': v['publicado'], 'tipo': '',
                           'url': 'https://www.youtube.com/watch?v=' + v['id'], 'estado': 'pendiente',
                           'pendiente': 'Video nuevo: falta resumir lo que dice de cada empresa.',
                           'descripcion': v['descripcion'], 'opiniones': []})
    d['videos'] = sorted(d['videos'] + nuevos, key=lambda v: v.get('fecha') or '', reverse=True)
    d['revisado'] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='minutes')
    json.dump(d, open(F, 'w'), ensure_ascii=False, indent=2)
    print('\n'.join(f"NUEVO {v['fecha']} {v['canal']}: {v['titulo']} ({v['url']})" for v in nuevos) or 'ninguno')

if __name__ == '__main__':
    main()
