"""Arma el visor de Te Sientas en un solo HTML.   python3 -I art/scripts/te_sientas_visor.py [carpeta_destino]"""
import base64
import json
import os
import subprocess
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ARMA = f"{RAIZ}/assets/optimized/weapons/ow-te-sientas"
DESTINO = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/Downloads/TeSientas")

codigo = subprocess.run(
    [f"{RAIZ}/node_modules/.bin/esbuild", f"{RAIZ}/art/scripts/te_sientas_visor.js", "--bundle", "--minify", "--format=esm", "--log-level=error"],
    check=True, capture_output=True, text=True, env={**os.environ, "NODE_PATH": f"{RAIZ}/apps/client/node_modules"}).stdout


def b64(ruta):
    with open(ruta, "rb") as f:
        return base64.b64encode(f.read()).decode()


datos = f"window.MODELO='{b64(f'{ARMA}/ow-te-sientas.glb')}';window.SONIDOS=" + json.dumps(
    {n: b64(f"{ARMA}/{n}.wav") for n in ("tajo_1", "tajo_2", "golpe_1", "golpe_2", "recarga")}) + ";"
codigo = codigo.replace('</script', '<\\/script')
html = f"""<!doctype html><html lang="es"><meta charset="utf-8"><title>Te Sientas · prueba</title>
<style>
html,body{{margin:0;height:100%;overflow:hidden;font-family:system-ui,sans-serif;background:#8c9eb8}}
canvas{{width:100%;height:100%;display:block;touch-action:none;outline:none}}
header{{position:fixed;top:14px;left:16px;color:#1b2333}} header h1{{margin:0;font-size:22px}} header p{{margin:4px 0 0;font-size:13px}}
nav{{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);display:flex;gap:10px;align-items:center;background:#fffd;padding:10px 14px;border-radius:14px;white-space:nowrap}}
button{{font-size:15px;font-weight:700;padding:10px 16px;border:0;border-radius:10px;background:#9b4fdb;color:#fff;cursor:pointer}}
label{{font-size:13px;display:flex;gap:4px;align-items:center}}
</style>
<canvas id="vista"></canvas>
<header><h1>Te Sientas</h1><p id="estado">Cargando…</p></header>
<nav><button id="tajo">Tajo</button><button id="recargar">Recargar</button><button id="frente">Vista del jugador</button>
<label><input type="checkbox" id="pega" checked>Le pega a algo</label><label><input type="checkbox" id="lento">Cámara lenta</label></nav>
<script>{datos}</script>
<script type="module">{codigo}</script>
</html>"""
os.makedirs(DESTINO, exist_ok=True)
with open(f"{DESTINO}/visor.html", "w") as f:
    f.write(html)
print("visor", len(html) // 1024, "KB en", DESTINO)
