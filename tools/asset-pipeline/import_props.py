"""Importa los recursos de prop hunt entregados en assets/officewarfareCompleto/prophunt."""
from pathlib import Path
import json
import shutil

ROOT = Path(__file__).resolve().parents[2]
source = ROOT / 'assets/officewarfareCompleto/prophunt'
output = ROOT / 'assets/optimized/environments/prop-hunt'
(output / 'sonidos').mkdir(parents=True, exist_ok=True)
shutil.copyfile(source / 'OWNivelPH.glb', output / 'office-tower-props.glb')
shutil.copyfile(source / 'OWProps.glb', output / 'props.glb')
for sound in sorted((source / 'sonidos').glob('*.wav')):
    shutil.copyfile(sound, output / 'sonidos' / sound.name)
level = json.loads((source / 'nivelPH.json').read_text(encoding='utf-8'))
props = json.loads((source / 'props.json').read_text(encoding='utf-8'))
# Puertas, ascensor y apariciones son iguales al edificio normal: solo cambian las cajas.
(ROOT / 'packages/game-config/src/prop-hunt-data.ts').write_text(
    '// Generado por tools/asset-pipeline/import_props.py. No editar a mano.\n'
    'export const propHuntColliders: readonly (readonly number[])[] = ' +
    json.dumps(level['colisiones'], separators=(',', ':')) + ';\n'
    "export type PropPlace = 'libre' | 'pared' | 'colgado';\n"
    'export interface PropType { id: string; nombre: string; nodo: string; lugar: PropPlace; tam: readonly number[]; base: number }\n'
    'export const propData: { porPiso: number; pisos: readonly Readonly<Record<string, number>>[]; props: readonly PropType[] } = ' +
    json.dumps(props, ensure_ascii=True, separators=(',', ':')) + ';\n', encoding='utf-8')
print(len(props['props']), 'props,', len(level['colisiones']), 'cajas')
