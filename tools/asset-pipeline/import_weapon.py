"""Importa un paquete suministrado; nunca ejecuta el visor HTML ni extrae rutas arbitrarias."""
import hashlib
import argparse
import json
import pathlib
import struct
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[2]

def inspect_glb(data):
    magic, version, length = struct.unpack_from('<III', data)
    if magic != 0x46546C67 or version != 2 or length != len(data):
        raise ValueError('Cabecera GLB 2.0 inválida.')
    size, kind = struct.unpack_from('<II', data, 12)
    if kind != 0x4E4F534A:
        raise ValueError('No se encontró el bloque JSON.')
    doc = json.loads(data[20:20 + size])
    if any('uri' in buffer for buffer in doc.get('buffers', [])):
        raise ValueError('El GLB depende de buffers externos.')
    if any('uri' in image for image in doc.get('images', [])):
        raise ValueError('El GLB depende de imágenes externas.')
    clips = []
    for animation in doc.get('animations', []):
        ends = [doc['accessors'][s['input']].get('max', [0])[0] for s in animation['samplers']]
        clips.append({'name': animation.get('name'), 'durationSeconds': max(ends), 'channels': len(animation['channels'])})
    triangles = sum(doc['accessors'][p['indices']]['count'] // 3 if 'indices' in p else doc['accessors'][p['attributes']['POSITION']]['count'] // 3 for mesh in doc.get('meshes', []) for p in mesh['primitives'] if p.get('mode', 4) == 4)
    return {'generator': doc.get('asset', {}).get('generator'), 'nodes': [n.get('name') for n in doc.get('nodes', [])], 'meshCount': len(doc.get('meshes', [])), 'triangles': triangles, 'materials': [m.get('name') for m in doc.get('materials', [])], 'images': [{'mimeType': i.get('mimeType'), 'bufferView': i.get('bufferView')} for i in doc.get('images', [])], 'extensionsUsed': doc.get('extensionsUsed', []), 'extensionsRequired': doc.get('extensionsRequired', []), 'animations': clips}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', nargs='?', default='assets/weapons/Heckler & Koch P2000-officewarfareAsssets.zip')
    parser.add_argument('--id', default='ow-2000')
    parser.add_argument('--model', default='OW2000.glb')
    args = parser.parse_args()
    if not args.id or any(c not in 'abcdefghijklmnopqrstuvwxyz0123456789-' for c in args.id):
        raise ValueError('El ID solo admite minúsculas, números y guiones.')
    ARCHIVE = (ROOT / args.archive).resolve()
    SOURCE = (ROOT / 'assets/source/weapons' / args.id).resolve()
    OUTPUT = (ROOT / 'assets/optimized/weapons' / args.id).resolve()
    for path in [ARCHIVE, SOURCE, OUTPUT]:
        if not path.is_relative_to((ROOT / 'assets').resolve()):
            raise ValueError('La ruta debe permanecer dentro de assets.')
    SOURCE.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ARCHIVE) as archive:
        entries = {}
        for info in archive.infolist():
            if info.is_dir() or info.filename.startswith('__MACOSX/'):
                continue
            name = pathlib.PurePosixPath(info.filename).name
            if name in entries:
                raise ValueError('El paquete contiene nombres repetidos en distintas carpetas.')
            entries[name] = info
        for name in [args.model, 'LEEME.md', 'vista_previa.png']:
            if pathlib.PurePosixPath(name).name != name or pathlib.Path(name).name != name or '\\' in name or ':' in name:
                raise ValueError('Usa un nombre de archivo, sin carpetas, en --model.')
            if name not in entries and name != args.model:
                continue
            info = entries[name]
            if info.file_size > 32 * 1024 * 1024:
                raise ValueError('Recurso demasiado grande para este importador.')
            (SOURCE / name).write_bytes(archive.read(info))
    data = (SOURCE / args.model).read_bytes()
    report = {'id': args.id, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'sourceArchive': str(ARCHIVE.relative_to(ROOT)).replace('\\', '/'), **inspect_glb(data)}
    (OUTPUT / f'{args.id}.glb').write_bytes(data)
    (OUTPUT / 'inspection.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
    print(json.dumps(report, indent=2, ensure_ascii=False))

if __name__ == '__main__':
    main()
