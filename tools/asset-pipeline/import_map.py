"""Importa el paquete de escenario sin ejecutar su visor o JavaScript."""
from pathlib import Path
import hashlib
import json
import math
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[2]
archive = ROOT / 'assets/scenario/officewarfareScene.zip'
source = ROOT / 'assets/source/environments/office-tower'
output = ROOT / 'assets/optimized/environments/office-tower'
allowed = {'OWNivel.glb', 'nivel.json', 'LEEME.md', 'vista_previa.png'}
with zipfile.ZipFile(archive) as package:
    entries = {}
    for entry in package.infolist():
        parts = Path(entry.filename).parts
        if '__MACOSX' in parts or entry.is_dir():
            continue
        relative = Path(*parts[1:])
        if relative.name not in allowed and not (relative.parent == Path('sonidos') and relative.suffix == '.wav'):
            continue
        target = (source / relative).resolve()
        if not target.is_relative_to(source.resolve()) or '\\' in entry.filename or ':' in entry.filename:
            raise ValueError('Ruta no permitida en el paquete')
        if str(relative) in entries:
            raise ValueError('Archivo duplicado')
        entries[str(relative)] = package.read(entry)
    for name in ('OWNivel.glb', 'nivel.json'):
        if name not in entries:
            raise ValueError(f'Falta {name}')
    data = json.loads(entries['nivel.json'])
    for box in data['colisiones'] + [door['caja'] for door in data['puertas']]:
        if len(box) != 6 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in box):
            raise ValueError('Collider invalido')
        if any(box[i] >= box[i + 3] for i in range(3)):
            raise ValueError('Collider invertido')
    if len(data['pisos']) != 6 or len(data['apariciones']) < 8:
        raise ValueError('Faltan pisos o apariciones')
    glb = entries['OWNivel.glb']
    magic, version, length = struct.unpack_from('<III', glb)
    if magic != 0x46546C67 or version != 2 or length != len(glb):
        raise ValueError('GLB invalido')
    size, kind = struct.unpack_from('<II', glb, 12)
    if kind != 0x4E4F534A:
        raise ValueError('Falta JSON de glTF')
    gltf = json.loads(glb[20:20 + size])
    if any('uri' in b for b in gltf.get('buffers', []) + gltf.get('images', [])):
        raise ValueError('El GLB necesita recursos externos')
    clips = {a['name'] for a in gltf['animations']}
    for door in data['puertas']:
        for suffix in ('Abrir', 'Cerrar'):
            if f"{door['nombre']}_{suffix}" not in clips:
                raise ValueError('Falta animacion de puerta')
    for relative, content in entries.items():
        target = source / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    output.mkdir(parents=True, exist_ok=True)
    (output / 'office-tower.glb').write_bytes(glb)
    for relative, content in entries.items():
        if relative.startswith('sonidos'):
            target = output / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
    # Datos compartidos sin dependencias de motor ni acceso a disco en runtime.
    (ROOT / 'packages/game-config/src/office-tower-data.ts').write_text(
        '// Generado por tools/asset-pipeline/import_map.py. No editar a mano.\nexport const towerData = ' +
        json.dumps(data, ensure_ascii=True, separators=(',', ':')) + ';\n', encoding='utf-8')
    report = {'id': 'office-tower', 'sourceArchive': str(archive.relative_to(ROOT)),
              'bytes': len(glb), 'sha256': hashlib.sha256(glb).hexdigest(),
              'meshes': len(gltf['meshes']), 'nodes': len(gltf['nodes']),
              'triangles': sum(gltf['accessors'][p['indices']]['count'] // 3 for m in gltf['meshes'] for p in m['primitives']),
              'materials': len(gltf['materials']), 'images': len(gltf['images']),
              'animations': sorted(clips), 'colliders': len(data['colisiones']),
              'doors': len(data['puertas']), 'spawns': len(data['apariciones']),
              'coordinateConversion': 'source (x,y,z) -> runtime (x,y,-z); GLB anchor rotation Y=PI',
              'geometryOptimization': 'Original GLB preserved; no decimation', 'editableBlend': None}
    (output / 'inspection.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({k: v for k, v in report.items() if k != 'animations'}))
