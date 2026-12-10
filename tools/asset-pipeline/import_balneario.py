"""Importa el balneario desde art/export: modelos al juego y datos a game-config."""
from pathlib import Path
import json
import shutil

ROOT = Path(__file__).resolve().parents[2]
source = ROOT / 'art/export'
output = ROOT / 'assets/optimized/environments/balneario'
output.mkdir(parents=True, exist_ok=True)
for original, name in (('OWBalneario', 'balneario'), ('OWBalnearioPH', 'balneario-vacio'), ('OWPropsBalneario', 'props')):
    shutil.copyfile(source / f'{original}.glb', output / f'{name}.glb')

def load(name):
    return json.loads((source / f'{name}.json').read_text(encoding='utf-8'))

full, empty, props = load('balneario'), load('balnearioPH'), load('propsBalneario')
# Prefijo "b_": varios nombres se repiten con los objetos del edificio.
types = [{**p, 'id': 'b_' + p['id'], 'lugar': 'libre' if p['lugar'] == 'flota' else p['lugar']} for p in props['props']]
zones = [{**z, 'pesos': {'b_' + k: v for k, v in z['pesos'].items()}} for z in props['zonas']]
data = {'colisiones': full['colisiones'], 'colisionesVacio': empty['colisiones'], 'apariciones': full['apariciones'],
        'agua': full['agua'], 'zonas': zones, 'libres': props['libres'], 'props': types}
(ROOT / 'packages/game-config/src/balneario-data.ts').write_text(
    '// Generado por tools/asset-pipeline/import_balneario.py. No editar a mano.\n'
    "import type { PropType } from './prop-hunt-data';\n"
    'export interface BalnearioData {\n'
    '  colisiones: readonly (readonly number[])[]; colisionesVacio: readonly (readonly number[])[];\n'
    '  apariciones: readonly { piso: number; pos: readonly number[] }[];\n'
    '  agua: readonly { nombre: string; superficie: number; caja: readonly number[] }[];\n'
    '  zonas: readonly { nombre: string; caja: readonly number[]; y: number; cantidad: number; pesos: Readonly<Record<string, number>> }[];\n'
    '  libres: readonly (readonly number[])[]; props: readonly PropType[];\n'
    '}\n'
    'export const balnearioData: BalnearioData = ' + json.dumps(data, ensure_ascii=True, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(types), 'props,', len(data['colisiones']), 'cajas,', len(zones), 'zonas')
