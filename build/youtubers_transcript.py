#!/usr/bin/env python3
"""Baja la transcripción de un video de YouTube con la API de Supadata (api.supadata.ai).

Uso: python3 build/youtubers_transcript.py VIDEO_ID [VIDEO_ID ...]
Escribe /tmp/transcripciones/<id>.txt (no se guarda en el repo) e imprime cuántas palabras trae.
La clave va como «network secret» del entorno para api.supadata.ai: el proxy la agrega al pedido,
así que aquí basta un valor de relleno (o SUPADATA_API_KEY si se corre fuera de la nube).
YouTube no deja leer los videos desde la nube («no eres un bot»); por eso se usa este servicio.
"""
import json, os, sys, time, urllib.parse, urllib.request

API = 'https://api.supadata.ai/v1/transcript'
KEY = os.environ.get('SUPADATA_API_KEY', 'sd_relleno')
OUT = '/tmp/transcripciones'

def pedir(url):
    req = urllib.request.Request(url, headers={'x-api-key': KEY, 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.status, json.loads(r.read().decode('utf-8'))

def transcripcion(vid):
    q = urllib.parse.urlencode({'url': 'https://www.youtube.com/watch?v=' + vid, 'lang': 'es', 'text': 'false', 'mode': 'native'})
    st, d = pedir(f'{API}?{q}')
    # videos largos: la API responde con un jobId y hay que consultar hasta que termine
    job = d.get('jobId')
    for _ in range(120):
        if not job:
            break
        time.sleep(5)
        st, d = pedir(f'{API}/{job}')
        if d.get('status') == 'failed':
            raise RuntimeError(f'falló: {json.dumps(d)[:300]}')
        if d.get('status') == 'completed' or d.get('content'):
            break
    c = d.get('content')
    if isinstance(c, list):  # trozos con offset en ms: una línea [mm:ss] por trozo, para anotar el minuto
        c = '\n'.join(f"[{int(x.get('offset', 0) // 60000)}:{int(x.get('offset', 0) // 1000 % 60):02d}] {x.get('text', '')}" for x in c)
    if not c:
        raise RuntimeError(f'sin transcripción: {json.dumps(d)[:300]}')
    return c

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for vid in sys.argv[1:]:
        try:
            t = transcripcion(vid)
            open(f'{OUT}/{vid}.txt', 'w').write(t)
            print(f'{vid}: {len(t.split())} palabras -> {OUT}/{vid}.txt')
        except Exception as e:
            print(f'{vid}: no se pudo ({e})')
