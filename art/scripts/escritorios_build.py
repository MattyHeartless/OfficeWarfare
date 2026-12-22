"""Mapa "Escritorios": los personajes miden lo que unos 10 cm y pelean entre las cosas de la oficina.

  Blender -b --factory-startup -P art/scripts/escritorios_build.py
Sale en la carpeta de arriba: OWEscritorios.glb, escritorios.json (choques y apariciones, y hacia arriba),
OWEscritorios.blend y vistas/*.png.  Marcas y pantallas son inventadas; el dibujo del pizarrón es del equipo.
"""
import bpy, bmesh, math, json, os, random
from mathutils import Vector, Matrix

random.seed(7)
# Sale en art/export/escritorios (o donde diga OW_SALIDA). El .blend y las vistas guardan rutas personales: solo con OW_SALIDA.
PROPIO = os.environ.get("OW_SALIDA")
OUT = PROPIO or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "export", "escritorios")
os.makedirs(OUT, exist_ok=True)
S = 0.18                       # metros de juego por cada centímetro real
FLOOR = -13.5                  # el piso de la oficina, muy abajo
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

COLORS = dict(
    madera=(0.62, 0.45, 0.30), veta=(0.52, 0.37, 0.24), canto=(0.45, 0.33, 0.23), pata=(0.10, 0.10, 0.11),
    negro=(0.035, 0.035, 0.04), grafito=(0.11, 0.12, 0.13), gris=(0.35, 0.36, 0.38), plata=(0.62, 0.64, 0.67),
    blanco=(0.86, 0.86, 0.84), crema=(0.82, 0.76, 0.62), azul=(0.05, 0.24, 0.52), azul_claro=(0.10, 0.45, 0.82),
    azul_palido=(0.30, 0.45, 0.72), rojo=(0.55, 0.05, 0.05), vino=(0.22, 0.03, 0.06), naranja=(0.85, 0.30, 0.04),
    amarillo=(0.90, 0.68, 0.06), verde=(0.08, 0.42, 0.13), verde_claro=(0.35, 0.62, 0.12), caqui=(0.27, 0.22, 0.14),
    caqui_osc=(0.14, 0.11, 0.08), mezclilla=(0.08, 0.12, 0.22), tortilla=(0.88, 0.74, 0.46), cuero=(0.40, 0.18, 0.09),
    pantalla=(0.015, 0.025, 0.05), codigo=(0.30, 0.55, 0.85), codigo2=(0.55, 0.80, 0.45), pared=(0.80, 0.78, 0.72),
    pizarron=(0.92, 0.92, 0.90), tinta=(0.05, 0.05, 0.06), persiana=(0.72, 0.55, 0.30), persiana2=(0.47, 0.32, 0.16),
    cielo=(0.75, 0.86, 0.98), panel=(0.28, 0.10, 0.04), panel2=(0.22, 0.08, 0.03), loseta=(0.72, 0.68, 0.63),
    loseta2=(0.60, 0.55, 0.50), moneda=(0.72, 0.55, 0.15), billete=(0.55, 0.60, 0.45))
EMIT = {'pantalla': 0.6, 'codigo': 1.2, 'codigo2': 1.2, 'azul_palido': 0.25, 'azul_claro': 0.15, 'cielo': 1.4}
MATS = {}
def mat(name):
    if name not in MATS:
        m = bpy.data.materials.new('Esc_' + name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']; c = (*COLORS[name], 1)
        b.inputs['Base Color'].default_value = c; m.diffuse_color = c
        b.inputs['Roughness'].default_value = 0.35 if name in ('negro', 'plata', 'azul', 'azul_claro', 'moneda') else 0.75
        b.inputs['Metallic'].default_value = 0.6 if name in ('plata', 'moneda') else 0.0
        if name in EMIT:
            b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = EMIT[name]
        MATS[name] = m
    return MATS[name]

SOLIDS, LIMITS = [], []
def solid(x0, y0, z0, x1, y1, z1):
    SOLIDS.append((min(x0, x1), min(y0, y1), min(z0, z1), max(x0, x1), max(y0, y1), max(z0, z1)))

def obj(name, bm, color, bevel=0.0):
    me = bpy.data.meshes.new(name)
    if bevel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', profile=0.5, clamp_overlap=True)
    bm.to_mesh(me); bm.free(); me.materials.append(mat(color))
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

def box(color, x0, y0, z0, x1, y1, z1, col=False, bevel=0.0, rz=0.0, rx=0.0, ry=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    o = obj(color, bm, color, bevel)
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.rotation_euler = (rx, ry, rz)
    if col: solid(x0, y0, z0, x1, y1, z1)
    return o

def cyl(color, x, y, z0, r, h, n=24, r2=None, col=False, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = obj(color, bm, color, bevel); o.location = (x, y, z0 + h / 2)
    if col: round_solid(x, y, z0, r, h)
    return o

def round_solid(x, y, z0, r, h):
    """Un redondo se aproxima con dos cajas cruzadas."""
    a, b = r * 0.92, r * 0.5
    solid(x - a, y - b, z0, x + a, y + b, z0 + h)
    solid(x - b, y - a, z0, x + b, y + a, z0 + h)

def ball(color, x, y, z, rx, ry=None, rz=None, rot=0.0, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    bmesh.ops.scale(bm, vec=(rx, ry or rx, rz or rx), verts=bm.verts)
    o = obj(color, bm, color); o.location = (x, y, z); o.rotation_euler = (0, 0, rot)
    for p in o.data.polygons: p.use_smooth = True
    return o

def tube(color, pts, r, name='cable'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.resolution_u = 10
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for p, co in zip(sp.bezier_points, pts): p.co = co; p.handle_left_type = p.handle_right_type = 'AUTO'
    cu.materials.append(mat(color))
    o = bpy.data.objects.new(name, cu); scene.collection.objects.link(o); return o

def cm(v): return v * S

def dibujo(x, y, z, h, side):
    """El dibujo del equipo, redibujado trazo por trazo como plumón. side -1: se ve desde -y; 1: desde +y."""
    trazos = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'escritorios_dibujo.json')))
    k = h / 2150.0
    def smooth(p):                                              # curva que pasa por todos los puntos
        out = [p[0]]
        for i in range(len(p) - 1):
            a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
            for j in range(1, 6):
                t = j / 5
                out.append(tuple(0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t ** 3) for n in (0, 1)))
        return out
    for kind, text in trazos:
        pts = [tuple(float(v) for v in p.split(',')) for p in text.split()]
        if kind != 'r' and len(pts) > 2: pts = smooth(pts)
        cu = bpy.data.curves.new('trazo', 'CURVE'); cu.dimensions = '3D'; small = max(max(v) - min(v) for v in zip(*pts)) < 70
        cu.bevel_depth = h * (0.0019 if small else 0.0025 if kind == 'a' else 0.0033); cu.bevel_resolution = 0; cu.use_fill_caps = True
        sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
        for q, (px, py) in zip(sp.points, pts): q.co = (x - side * (px - 962) * k, y, z + (2150 - py) * k, 1)
        cu.materials.append(mat('azul' if kind == 'a' else 'tinta'))
        scene.collection.objects.link(bpy.data.objects.new('trazo', cu))

# ---------------------------------------------------------------- piezas
def monitor(x, y, face, screen, w=cm(60), h=cm(34)):
    """face = -1 mira hacia -y (mesa del pizarrón), 1 hacia +y (mesa de la ventana)."""
    lift = cm(13)
    box('grafito', x - 2.0, y - 1.5, 0, x + 2.0, y + 1.5, 0.2, col=True, bevel=0.08)
    back = y - face * 0.7
    box('grafito', x - 0.45, back - 0.25, 0, x + 0.45, back + 0.25, lift + h * 0.55, col=True, bevel=0.1)
    front = back + face * 0.55
    box('negro', x - w / 2, front - 0.18, lift, x + w / 2, front + 0.18, lift + h, col=True, bevel=0.06)
    f = front + face * 0.19
    def panel(color, a, b, c, d, lay=0):
        g = f + face * lay * 0.006
        box(color, x + a, g - 0.004, lift + b, x + c, g + 0.004, lift + d)
    panel('azul_palido' if screen == 'fondo' else screen, -w / 2 + .2, .35, w / 2 - .2, h - .2)
    if screen == 'pantalla':
        z = h - 0.7
        while z > 0.8:
            a = -w / 2 + .6 + random.choice((0, .4, .8))
            panel(random.choice(('codigo', 'codigo', 'codigo2', 'blanco')), a, z, a + random.uniform(1, w - 2.4), z + .1, 1); z -= 0.3
    elif screen == 'blanco':
        panel('azul_claro', -w / 2 + .2, h - .7, w / 2 - .2, h - .2, 1)
        for i in range(9):
            z = h - 1.3 - i * .48; panel('gris', -w / 2 + .7, z, -w / 2 + .7 + random.uniform(2, 7), z + .12, 1)
        panel('azul', -1.2, 1.0, 3.8, 3.0, 1)
    else:                                                       # fondo de pantalla: olas inventadas
        for i in range(9):
            cx, cz = -1.2 + i * 0.32, h * 0.38 + math.sin(i * 0.9) * 0.9
            bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=40, radius=1)
            o = obj('ola', bm, ('azul', 'azul_claro', 'azul_palido')[i % 3], 0); o.scale = (1.9 - i * .08, 1.25, 1)
            o.rotation_euler = (math.pi / 2, i * 0.35, 0); o.location = (x + cx, f + face * (0.008 + i * 0.003), lift + cz)
        panel('grafito', -w / 2 + .2, .35, w / 2 - .2, .75, 5)
        for i in range(9): panel(('azul_claro', 'amarillo', 'blanco', 'naranja')[i % 4], -1.6 + i * .36, .42, -1.38 + i * .36, .66, 6)

def laptop(x, y, face, lit=True):
    """face: hacia dónde mira la pantalla (la bisagra queda del otro lado)."""
    w, d, t = cm(34), cm(23), cm(1.9)
    box('plata', x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, t, col=True, bevel=0.07)
    near = y + face * d / 2
    for r in range(5):
        for k in range(13):
            kx = x - w / 2 + 0.3 + k * 0.43; ky = y - face * (d * 0.36 - r * 0.45)
            box('grafito', kx, ky - .18, t, kx + .36, ky + .18, t + .04)
    box('gris', x - 1.0, near - face * 1.2 - .42, t, x + 1.0, near - face * 1.2 + .42, t + .012)
    hinge = y - face * d / 2; ang = math.radians(18); H = d
    tilt = face * ang                                            # se echa hacia atrás
    cy = hinge - face * math.sin(ang) * H / 2; cz = t + math.cos(ang) * H / 2
    for color, off, sw, sh in (('plata', 0.0, w, H), ('pantalla' if lit else 'negro', face * 0.09, w - .3, H - .3)):
        o = box(color, -sw / 2, -0.06, -sh / 2, sw / 2, 0.06, sh / 2, bevel=0.03)
        o.location = (x, cy + off * math.cos(ang), cz + abs(off) * math.sin(ang)); o.rotation_euler = (tilt, 0, 0)
    if lit:
        for i in range(10):
            s = H * 0.38 - i * H * 0.075; a = -w / 2 + .5 + random.choice((0, .3, .6))
            o = box(random.choice(('codigo', 'blanco', 'codigo2')), -0.5, -0.004, -0.04, 0.5, 0.004, 0.04)
            L = random.uniform(1, w - 1.8); o.scale.x = L
            o.location = (x + a + L / 2, cy + face * 0.16 * math.cos(ang) - face * math.sin(ang) * s, cz + math.cos(ang) * s + 0.16 * math.sin(ang))
            o.rotation_euler = (tilt, 0, 0)
    for i in range(6):                                           # choque de la tapa inclinada, por tramos
        a, b = i / 6, (i + 1) / 6
        ya = hinge - face * math.sin(ang) * H * a; yb = hinge - face * math.sin(ang) * H * b
        solid(x - w / 2, min(ya, yb) - .08, t + math.cos(ang) * H * a, x + w / 2, max(ya, yb) + .08, t + math.cos(ang) * H * b)

def mouse(x, y, rot=0.0):
    for color, z, rx, ry, rz in (('grafito', .2, .58, 1.05, .28), ('negro', .36, .55, 1.0, .38)):
        ball(color, x, y, z, rx, ry, rz, rot)
    cyl('gris', x, y + 0.45, 0.6, 0.09, 0.14, 12)
    solid(x - 0.55, y - 0.95, 0, x + 0.55, y + 0.95, 0.68)

def bottle(x, y):                                               # termo azul con asa
    r = cm(3.8)
    cyl('azul', x, y, 0, r, cm(21), bevel=0.12, col=True)
    cyl('plata', x, y, cm(21), r * 0.82, cm(1.4))
    cyl('negro', x, y, cm(22.4), r * 0.86, cm(2.6), bevel=0.05, col=True)
    cyl('negro', x, y, cm(25), r * 0.4, cm(2), bevel=0.05)
    tube('negro', [(x + .5, y, cm(24.5)), (x + 1.15, y, cm(24)), (x + 1.1, y, cm(19.5)), (x + .68, y, cm(19))], 0.11, 'asa')
    for k in range(5): box('blanco', x - .06, y - r - .012, cm(6 + k * 1.1), x + .06, y - r + .02, cm(6.8 + k * 1.1))

def tumbler(x, y):                                              # vaso térmico con agarradera
    cyl('azul_claro', x, y, 0, cm(3.6), cm(9), r2=cm(4.6), bevel=0.06)
    cyl('azul_claro', x, y, cm(9), cm(4.6), cm(9)); round_solid(x, y, 0, cm(4.5), cm(20))
    cyl('plata', x, y, cm(18), cm(4.7), cm(1.6), bevel=0.04); cyl('grafito', x, y, cm(19.6), cm(4.4), cm(.7))
    tube('azul_claro', [(x + .8, y, cm(16.5)), (x + 1.55, y, cm(15.5)), (x + 1.5, y, cm(9)), (x + .75, y, cm(8))], 0.17, 'asa')

def mug(x, y, color='negro'):
    cyl(color, x, y, 0, cm(4), cm(10), bevel=0.08, col=True)
    cyl('plata', x, y, cm(10), cm(3.9), cm(.6)); cyl('grafito', x, y, cm(10.6), cm(3.2), cm(.5))
    ball('azul_claro', x - .25, y - cm(4) - .0, cm(5.4), .16, .05, .16)
    box('blanco', x, y - cm(4) - .02, cm(5.0), x + .45, y - cm(4) + .02, cm(5.7))

def sauce(x, y, color='naranja', h=18):
    r = cm(2.9)
    cyl(color, x, y, 0, r, cm(h * .68), bevel=0.1, col=True)
    cyl(color, x, y, cm(h * .68), r, cm(h * .14), r2=r * 0.42)
    cyl(color, x, y, cm(h * .82), r * 0.42, cm(h * .1)); cyl('rojo', x, y, cm(h * .92), r * .48, cm(h * .08))
    cyl('verde', x, y, cm(h * .18), r * 1.015, cm(h * .32), col=False)
    ball('amarillo', x, y - r - .01, cm(h * .34), .28, .04, .2)

def rubik(x, y):
    a = cm(5.7)
    box('negro', x - a / 2, y - a / 2, 0, x + a / 2, y + a / 2, a, col=True, bevel=0.06)
    q = a / 3
    for i in range(3):
        for j in range(3):
            u, v = -a / 2 + i * q + .03, -a / 2 + j * q + .03
            box('verde', x + u, y - a / 2 - .012, a / 2 + v, x + u + q - .06, y - a / 2 + .01, a / 2 + v + q - .06)
            box('rojo', x - a / 2 - .012, y + u, a / 2 + v, x - a / 2 + .01, y + u + q - .06, a / 2 + v + q - .06)
            box('blanco', x + u, y + v, a - .01, x + u + q - .06, y + v + q - .06, a + .012)

def soccer(x, y):
    r = cm(1.7); ball('blanco', x, y, r, r)
    for d in ((0, 0, 1), (.9, 0, .3), (-.5, .8, .2), (-.45, -.85, .2), (.4, .6, -.6), (0, -.6, .75)):
        v = Vector(d).normalized() * r * 0.93
        ball('negro', x + v.x, y + v.y, r + v.z, r * .26, sub=1)
    round_solid(x, y, 0, r, r * 1.8)

def lipbalm(x, y):
    cyl('azul', x, y, cm(1.5), cm(1.05), cm(5.2), col=False); cyl('blanco', x, y, 0, cm(1.0), cm(1.5))
    cyl('azul', x, y, cm(6.7), cm(1.05), cm(.5), bevel=.03); box('blanco', x - .08, y - cm(1.05) - .01, cm(2.5), x + .08, y - cm(1.05) + .02, cm(5.8))
    round_solid(x, y, 0, cm(1.05), cm(7.2))

def tortillas(x, y):
    z = 0
    for i in range(11):
        cyl('tortilla', x + random.uniform(-.1, .1), y + random.uniform(-.1, .1), z, cm(7.6), .115, 28, bevel=.03); z += .12
    cyl('naranja', x, y, z, cm(5), .012, 28); cyl('tortilla', x, y, z + .012, cm(2.4), .012, 20)
    round_solid(x, y, 0, cm(7.6), z)
    for i in range(3):                                           # escalón: tortillas sueltas
        cyl('tortilla', x - 2.0, y - .4, i * .14, cm(5.6), .13, 24, bevel=.03)
    round_solid(x - 2.0, y - .4, 0, cm(5.6), .42)

def backpack(x, y):
    parts = [(0, 0, 3.0, 3.3, 2.0, 3.2, 'caqui'), (0.1, 1.9, 2.0, 2.6, 0.9, 2.1, 'caqui'), (-.2, -.4, 6.0, 2.9, 1.7, 1.7, 'caqui_osc')]
    for px, py, z, rx, ry, rz, c in parts:
        ball(c, x + px, y + py, z, rx, ry, rz)
    solid(x - 2.8, y - 1.6, 0, x + 2.8, y + 1.6, 5.6); solid(x - 2.1, y - 1.5, 5.6, x + 2.1, y + .8, 7.4)
    solid(x - 1.9, y + 1.6, 0, x + 2.1, y + 2.6, 3.4)
    tube('negro', [(x - 2.4, y + 2.4, 3.6), (x, y + 2.95, 3.9), (x + 2.4, y + 2.4, 3.6)], .09, 'cierre')
    tube('negro', [(x - 1.0, y - .4, 7.6), (x, y - .4, 8.6), (x + 1.0, y - .4, 7.6)], .22, 'asa')
    tube('negro', [(x + 2.6, y + 1.2, 2.5), (x + 4.4, y + 2.8, .15), (x + 7.5, y + 3.4, .12), (x + 9.0, y + 4.6, .12)], .16, 'correa')

def cloth(x, y, color='vino'):
    for i in range(14):
        ball(color, x + random.uniform(-1.6, 1.6), y + random.uniform(-.9, .9), random.uniform(.2, .9),
             random.uniform(.8, 1.7), random.uniform(.5, 1.1), random.uniform(.35, .85), random.uniform(0, 3), sub=2)
    solid(x - 2.3, y - 1.3, 0, x + 2.3, y + 1.3, 1.15)

def bag(x, y):                                                   # lonchera de mezclilla
    box('mezclilla', x - 2.6, y - 1.6, 0, x + 2.6, y + 1.6, 4.4, col=True, bevel=0.6)
    box('grafito', x - 2.3, y - 1.4, 4.35, x + 2.3, y + 1.4, 4.55)
    for s in (-1, 1):
        tube('cuero', [(x - 1.5, y + s * 1.62, 1.2), (x - 1.3, y + s * 1.7, 4.3), (x, y + s * 1.2, 5.9), (x + 1.3, y + s * 1.7, 4.3), (x + 1.5, y + s * 1.62, 1.2)], .17, 'asa')

def phone(x, y, color='negro'):
    w, d = cm(7.5), cm(15.5)
    box(color, x - d / 2, y - w / 2, 0, x + d / 2, y + w / 2, .15, col=True, bevel=.06)
    box('pantalla', x - d / 2 + .12, y - w / 2 + .08, .151, x + d / 2 - .12, y + w / 2 - .08, .158)

def tablet(x, y):
    w, d = cm(29), cm(21)
    box('grafito', x - w / 2, y - d / 2, 0, x + w / 2, y + d / 2, .22, col=True, bevel=.09)
    box('negro', x - w / 2, y + .25, .221, x + w / 2, y + .29, .226)
    cyl('negro', x + w / 2 - .7, y + d / 2 - .65, .22, .24, .03); cyl('azul', x + w / 2 - .7, y + d / 2 - .65, .25, .1, .02)
    o = cyl('crema', 0, 0, 0, .09, cm(16), 12); o.rotation_euler = (0, math.pi / 2, 0); o.location = (x, y - d / 2 - .12, .1)

def charger(x, y):
    box('gris', x - 1.5, y - .75, 0, x + 1.5, y + .75, .34, col=True, bevel=.25)
    box('grafito', x - 1.3, y - .6, .33, x - .05, y + .6, .36, bevel=.1); box('grafito', x + .1, y - .6, .33, x + 1.3, y + .6, .36, bevel=.1)

def wristrest(x, y):
    box('negro', x - 1.3, y - .7, 0, x + 1.3, y + .7, .42, col=True, bevel=.2)
    for i in range(6):
        for j in range(3): ball('negro', x - 1.0 + i * .4, y - .4 + j * .4, .42, .13, .13, .06, sub=1)

def coins(x, y):
    box('billete', x - 1.3, y - .45, 0, x + 1.3, y + .45, .03, rz=0.3); box('crema', x - .9, y - .3, .03, x + .9, y + .3, .05, rz=0.3)
    for i, (dx, dy) in enumerate(((1.6, .2), (2.1, -.5), (1.75, -.1))):
        cyl('moneda', x + dx, y + dy, i * .08 if i == 2 else 0, .25, .07, 20, bevel=.015)

def foodbag(x, y):
    for i in range(16):
        ball(random.choice(('caqui', 'tortilla', 'caqui', 'gris')), x + random.uniform(-1.3, 1.3), y + random.uniform(-.8, .8), random.uniform(.3, 1.1),
             random.uniform(.5, 1.0), random.uniform(.4, .8), random.uniform(.3, .6), random.uniform(0, 3), sub=1)
    tube('plata', [(x + 1.6, y, .4), (x + 2.4, y + .2, .9), (x + 2.9, y - .2, .5)], .14, 'nudo')
    solid(x - 1.9, y - 1.1, 0, x + 1.9, y + 1.1, 1.25)

def mousepad(x, y):
    cyl('negro', x, y, 0, cm(11), .06, 48); ball('grafito', x + .2, y - 1.5, .06, 1.3, .65, .3)

def usbhub(x, y):
    box('gris', x - cm(5.5), y - cm(1.6), 0, x + cm(5.5), y + cm(1.6), .26, col=True, bevel=.09)
    for i in range(4): box('negro', x - .7 + i * .42, y - cm(1.6) - .012, .08, x - .45 + i * .42, y - cm(1.6) + .02, .17)
    tube('grafito', [(x + .98, y, .13), (x + 2.0, y - .5, .08), (x + 2.2, y - 2.2, .08)], .08)

def brick(x, y, color='blanco', h=.55):                          # cargador de pared
    box(color, x - .8, y - .5, 0, x + .8, y + .5, h, col=True, bevel=.12)
    for s in (-.3, .3): box('grafito', x + s - .09, y - .28, h, x + s + .09, y + .28, h + .008)

def candy(x, y):                                                 # cajita de dulces sin marca
    box('crema', x - 1.8, y - .7, 0, x + 1.8, y + .7, .55, col=True, bevel=.08)
    box('verde_claro', x - 1.6, y - .72, .08, x - .2, y + .72, .56); box('rojo', x + .5, y - .3, .551, x + 1.4, y + .3, .565)
    for i in range(5): ball('cuero', x - 1.3 + i * .65, y - .78, .26, .24, .12, .24, sub=2)

def figurine(x, y):
    cyl('plata', x, y, 0, cm(3), .22, 32, bevel=.06); cyl('grafito', x, y, .22, cm(2.5), .02, 32)
    ball('grafito', x, y, .55, .42, .28, .34); ball('cuero', x - .2, y, 1.0, .25); ball('negro', x - .2, y, 1.16, .26, .26, .16)
    tube('mezclilla', [(x + .1, y, .5), (x + .6, y - .1, .55), (x + .75, y - .3, .35)], .12, 'pierna')
    round_solid(x, y, 0, cm(3), .3)

def card(x, y):
    box('amarillo', x - cm(4.3), y - cm(2.7), 0, x + cm(4.3), y + cm(2.7), .03, rz=.25)
    cyl('blanco', x - .25, y + .05, .03, .22, .005, 20); ball('cuero', x - .25, y + .05, .04, .12, .12, .01)

def stickers(x, y):
    for i, c in enumerate(('blanco', 'vino', 'blanco', 'grafito')):
        cyl(c, x + i * .7, y + math.sin(i * 2) * .25, i * .004, .55 - i * .05, .012, 7)

def powerbrick(x, y):
    box('grafito', x - 2.0, y - .8, 0, x + 2.0, y + .8, .62, col=True, bevel=.14); box('gris', x - 1.2, y - .45, .62, x + 1.2, y + .45, .63)

def fan(x, y):                                                   # ventilador de mesa
    cyl('crema', x, y, 0, 1.3, .35, bevel=.1, col=True); cyl('crema', x, y, .35, .25, 2.6, col=True)
    for r in (2.2, 1.5, .8):
        tube('crema', [(x + r * math.cos(a), y, 4.6 + r * math.sin(a)) for a in [i * math.pi / 6 for i in range(13)]], .06, 'aro')
    for i in range(10):
        a = i * math.pi / 5; tube('crema', [(x, y - .25, 4.6), (x + 2.2 * math.cos(a), y, 4.6 + 2.2 * math.sin(a))], .035, 'rayo')
    ball('gris', x, y + .3, 4.6, .6, .5, .6)
    solid(x - 1.9, y - .25, 2.7, x + 1.9, y + .25, 6.5)

def notebooks(x, y, steps, dx=1, dy=0, colors=('rojo', 'azul', 'verde', 'amarillo', 'grafito', 'vino', 'naranja')):
    """Escalera de libretas: cada escalón sube 0.45 (se sube sin saltar)."""
    for i in range(steps):
        cx, cy, h = x + dx * i * 1.1, y + dy * i * 1.1, (i + 1) * 0.45
        hw, hd = (0.75, 1.6) if dx else (1.6, 0.75)
        for k in range(i + 1):
            j = random.uniform(-.06, .06)
            box(colors[(k + steps) % len(colors)], cx - hw + j, cy - hd, k * .45 + .02, cx + hw + j, cy + hd, k * .45 + .43, bevel=.05)
            box('blanco', cx - hw + j + .08, cy - hd - .012, k * .45 + .1, cx + hw + j - .08, cy + hd + .012, k * .45 + .35)
        solid(cx - .75 if dx else cx - 1.6, cy - 1.6 if dx else cy - .75, 0, cx + .75 if dx else cx + 1.6, cy + 1.6 if dx else cy + .75, h)

def bigbox(x0, y0, x1, y1, h, color='cuero'):
    box(color, x0, y0, 0, x1, y1, h, col=True, bevel=.1)
    box('crema', (x0 + x1) / 2 - .35, y0 - .012, h - .9, (x0 + x1) / 2 + .35, y1 + .012, h + .012)

# ---------------------------------------------------------------- el salón: cuadrado, mesas en las cuatro paredes
H, D = 40.0, 13.5                       # medio lado del salón y fondo de las mesas
TOPS = [(-H, H - D, H, H), (-H, -H, H, -H + D), (-H, -H + D, -H + D, H - D), (H - D, -H + D, H, H - D)]
for x0, y0, x1, y1 in TOPS:
    box('madera', x0, y0, -0.55, x1, y1, 0.0); solid(x0, y0, -0.7, x1, y1, 0.0)
    for _ in range(int((x1 - x0) * (y1 - y0) / 7)):
        along = (x1 - x0) >= (y1 - y0); L = random.uniform(1.5, 6)
        x = random.uniform(x0, x1 - (L if along else .1)); y = random.uniform(y0 + .1, y1 - (.1 if along else L))
        box('veta', x, y, 0.001, x + (L if along else .05), y + (.05 if along else L), 0.004)

def placed(build, angle, tx, ty):
    """Construye en coordenadas de un puesto (la pared queda en +y) y lo lleva a su lado del salón, choques incluidos."""
    before = set(scene.collection.objects); n = len(SOLIDS)
    build(); bpy.context.view_layer.update()
    T = Matrix.Translation((tx, ty, 0)) @ Matrix.Rotation(angle, 4, 'Z')
    for o in set(scene.collection.objects) - before: o.matrix_world = T @ o.matrix_world
    c, si = round(math.cos(angle)), round(math.sin(angle))
    for i in range(n, len(SOLIDS)):
        x0, y0, z0, x1, y1, z1 = SOLIDS[i]
        px = [c * x - si * y + tx for x in (x0, x1) for y in (y0, y1)]; py = [si * x + c * y + ty for x in (x0, x1) for y in (y0, y1)]
        SOLIDS[i] = (min(px), min(py), z0, max(px), max(py), z1)

def chair(x, y, face):
    z = FLOOR
    for i in range(5):
        a = i * 2 * math.pi / 5
        tube('negro', [(x, y, z + 1.2), (x + 5 * math.cos(a), y + 5 * math.sin(a), z + .9)], .45, 'base')
        ball('grafito', x + 5 * math.cos(a), y + 5 * math.sin(a), z + .5, .55)
    cyl('gris', x, y, z + 1.2, .6, 6.0); box('grafito', x - 4.2, y - 4.2, z + 7.2, x + 4.2, y + 4.2, z + 8.6, bevel=.6)
    box('negro', x - 4.0, y + face * 4.2 - .5, z + 8.8, x + 4.0, y + face * 4.2 + .5, z + 13.0, bevel=.5)
    box('grafito', x - .6, y + face * 4.2 - .4, z + 7.8, x + .6, y + face * 4.2 + .4, z + 9.2)

def legs():
    for px in (-12.4, 11.8):
        for py in (0.8, 12.0): box('pata', px, py, FLOOR, px + 0.6, py + 0.6, -0.55)

# Puestos: x de -13 a 13 a lo largo de la mesa; y de 0 (orilla hacia el centro) a 13.5 (pared).
def puesto_tablet():                                             # foto 1
    tablet(-8.5, 3.6); charger(-3.6, 3.4); wristrest(-1.2, 5.0); wristrest(-1.2, 2.4)
    laptop(3.6, 5.2, -1); coins(9.0, 2.6); monitor(3.0, 11.2, -1, 'blanco')
    tumbler(-5.0, 9.0); sauce(-7.6, 8.4); sauce(-8.9, 9.6, 'rojo', 16); sauce(-9.9, 8.1, 'rojo', 14); mug(-11.2, 4.6)
    mouse(9.4, 6.2, .3); foodbag(10.6, 10.4); notebooks(-12.0, 11.8, 4)
    tube('negro', [(-3.4, 4.2, .15), (0, 0.9, .08), (7, 1.0, .08), (9.6, 5.0, .2)], .07)
def puesto_mochila():                                            # foto 3
    backpack(7.0, 9.2); cloth(0.0, 10.6); tortillas(-2.4, 4.6); bottle(-6.6, 4.4)
    laptop(-10.0, 7.2, -1); phone(2.6, 2.6); mouse(5.0, 3.6, -.4); mouse(7.6, 2.8, .2)
    usbhub(11.0, 3.6); brick(-12.0, 3.0); card(1.6, 6.4); bag(-4.6, 10.8)
    tube('amarillo', [(2.0, 4.8, .12), (5.4, 5.2, .12)], .11, 'pluma')
def puesto_cubo():                                               # foto 2
    monitor(0, 11.2, -1, 'fondo', cm(68), cm(39))
    rubik(1.8, 8.2); figurine(-.4, 8.0); soccer(.9, 6.8); candy(-2.8, 6.6); stickers(-4.6, 5.6); mousepad(5.6, 3.6); mouse(5.6, 3.4)
    lipbalm(7.4, 7.6); powerbrick(8.4, 11.4); fan(-10.0, 11.6); laptop(-8.6, 5.4, -1, lit=False); mug(11.0, 5.0, 'rojo')
    rubik(10.4, 9.0); wristrest(-3.0, 2.0)
    tube('negro', [(.6, 12.4, 1.6), (3.5, 10.8, .1), (5.5, 8.4, .1), (8.4, 11.0, .3)], .11)
def puesto_monitores():
    monitor(-6.0, 11.2, -1, 'pantalla'); monitor(6.4, 11.2, -1, 'blanco'); laptop(-1.0, 4.8, -1)
    bag(10.6, 4.2); mouse(3.6, 4.0, .2); phone(-6.6, 3.0); mug(5.8, 7.6, 'blanco'); tumbler(-10.8, 6.4)
    notebooks(8.6, 7.6, 3); bigbox(-12.6, 9.6, -9.4, 12.6, 1.8); foodbag(0.4, 9.6); candy(-7.4, 6.8)
    tube('grafito', [(-6, 12.0, .2), (-1, 12.8, .08), (4, 12.4, .08), (6.4, 12.0, .4)], .09)

PUESTOS = (puesto_tablet, puesto_mochila, puesto_cubo, puesto_monitores)
LADOS = [(0.0, lambda u: (u, H - D)), (math.pi, lambda u: (-u, -H + D)),             # pizarrón y ventana
         (math.pi / 2, lambda u: (-H + D, u)), (-math.pi / 2, lambda u: (H - D, -u))]  # madera y puerta
k = 0
for lado, (angle, at) in enumerate(LADOS):
    for u in ((-26.7, 0.0, 26.7) if lado < 2 else (-13.25, 13.25)):
        fn = PUESTOS[k % 4]; k += 1
        def build(fn=fn, u=u, lado=lado):
            legs(); fn()
            chair(random.uniform(-4, 4), -3.0, -1)
        placed(build, angle, *at(u))

# ---------------------------------------------------------------- el centro: pizarrón de pie y puentes
def ticks(x0, x1, y0, y1, z, along_x):
    n = int(((x1 - x0) if along_x else (y1 - y0)) / .45)
    for i in range(n):
        L = 0.8 if i % 5 == 0 else 0.4
        if along_x: box('tinta', x0 + i * .45, y0, z, x0 + i * .45 + .08, y0 + L, z + .004)
        else: box('tinta', x0, y0 + i * .45, z, x0 + L, y0 + i * .45 + .08, z + .004)
PUENTES = [(-H + D, -18.0, H - D, -14.0, 'amarillo'), (-H + D, 14.0, H - D, 18.0, 'verde_claro'),   # de lado a lado
           (-9.0, 3.5, -5.0, H - D, 'azul'), (5.0, -H + D, 9.0, -3.5, 'cuero')]                     # hasta el pizarrón
for n, (x0, y0, x1, y1, color) in enumerate(PUENTES):
    z = 0.0 + n * 0.002
    box(color, x0, y0, -0.25, x1, y1, z + .02, bevel=.04); solid(x0, y0, -0.35, x1, y1, 0.0)
    ticks(x0, x1, y0, y1, z + .021, (x1 - x0) > (y1 - y0))
BASE = (-18.0, -3.5, 18.0, 3.5)                                  # repisa del pizarrón: se camina alrededor
box('plata', BASE[0], BASE[1], -0.6, BASE[2], BASE[3], -0.001, bevel=.1); solid(BASE[0], BASE[1], -0.7, BASE[2], BASE[3], 0.0)
box('pizarron', -13.6, -0.25, 0.6, 13.6, 0.25, 13.0); solid(-14, -0.45, 0, 14, 0.45, 13.4)
box('gris', -14, -0.45, 0.0, 14, 0.45, 0.6); box('gris', -14, -0.45, 13.0, 14, 0.45, 13.4)
for sx in (-14, 13.5):
    box('gris', sx, -0.45, 0.0, sx + .5, 0.45, 13.4)
    box('grafito', sx, -0.35, FLOOR + 1.2, sx + .5, 0.35, -0.6); box('grafito', sx - .2, -5, FLOOR + .8, sx + .7, 5, FLOOR + 1.4)
    for yy in (-4.6, 4.6): ball('negro', sx + .25, yy, FLOOR + .5, .55)
for side in (-1, 1): dibujo(side * 9.65, side * .27, .9, 11.8, side)       # por las dos caras, pegado a la orilla izquierda
for x, y, color in ((-11, 2.2, 'rojo'), (2.0, 2.4, 'azul_claro'), (11.5, -2.2, 'verde'), (-3, -2.4, 'negro')):   # plumones gigantes
    box(color, x - 1.5, y - .45, 0, x + 1.5, y + .45, .85, col=True, bevel=.3); box('blanco', x + 1.5, y - .35, .08, x + 2.1, y + .35, .75, col=True, bevel=.15)
box('grafito', -16.8, -1.2, 0, -15.4, 1.2, 1.0, col=True, bevel=.2); box('crema', -16.8, -1.2, 1.0, -15.4, 1.2, 1.3, bevel=.1)   # borrador

# ---------------------------------------------------------------- las cuatro paredes
W = H + .2; TOP = 24
box('loseta', -W - 1, -W - 1, FLOOR - 0.3, W + 1, W + 1, FLOOR)
for i in range(-10, 10):
    for j in range(-10, 10):
        if (i + j) % 2: box('loseta2', i * 4, j * 4, FLOOR, i * 4 + 4, j * 4 + 4, FLOOR + .02)
box('pared', -W - .6, W, FLOOR, W + .6, W + .6, TOP)             # pizarrón en la pared
box('plata', -30, W - .12, 4.4, 30, W, 19.6); box('pizarron', -29.7, W - .16, 4.7, 29.7, W - .1, 19.3)
def doodle(pts): tube('tinta', [(x, W - .2, z) for x, z in pts], .09, 'dibujo')
def ring(x, z, r, n=12): doodle([(x + r * math.cos(i * 2 * math.pi / n), z + r * math.sin(i * 2 * math.pi / n)) for i in range(n + 1)])
dibujo(-25.05, W - .18, 5.0, 14.0, -1)
for sx, sz, r in ((-9, 16.5, 1.1), (9, 17, .9), (26, 14, 1.2), (19, 7, .9)):
    doodle([(sx + (r if i % 2 == 0 else r * .4) * math.sin(i * math.pi / 5), sz + (r if i % 2 == 0 else r * .4) * math.cos(i * math.pi / 5)) for i in range(11)])
box('cielo', -W, -W - .7, 0, W, -W - .6, TOP); box('pared', -W - .6, -W - .6, FLOOR, W + .6, -W, 0)   # ventana con persiana
z = 0.4; n = 0
while z < TOP - 1:
    box('persiana' if n % 2 else 'persiana2', -W, -W - .12, z, W, -W, z + 1.1, rx=.12); z += 1.6; n += 1
for x in (-W, -20, 0, 20, W - .5): box('blanco', x, -W - .5, 0, x + .5, -W - .2, TOP)
box('pared', -W - .6, -W, FLOOR, -W, W, TOP)                     # pared de madera con aire acondicionado
for i in range(int(2 * W / 1.6)):
    box('panel' if i % 2 else 'panel2', -W, -W + i * 1.6, FLOOR, -W + .2, -W + i * 1.6 + 1.55, 20)
box('blanco', -W + .1, -7, 13.0, -W + 2.2, 7, 17.4, bevel=.5); box('grafito', -W + 2.15, -6, 13.6, -W + 2.25, 6, 14.4); box('codigo', -W + 2.2, 5, 15.4, -W + 2.26, 5.6, 15.8)
box('pared', W, -W, FLOOR, W + .6, W, TOP)                       # pared de la puerta
box('blanco', W - .15, -4, FLOOR, W, 8, 16); box('cielo', W - .2, -2.8, FLOOR + 1, W - .14, 6.8, 15); box('gris', W - .4, 6, 1.0, W - .15, 6.6, 1.6)
box('canto', W - 3.2, -26, 13.0, W, -12, 13.6)                    # repisa con el peluche inventado
ball('verde_claro', W - 1.6, -19, 15.4, 1.4, 1.5, 1.8); ball('verde_claro', W - 1.6, -19, 17.7, 1.3)
for yy in (-19.45, -18.55):
    ball('blanco', W - 2.7, yy, 18.1, .3); ball('negro', W - 2.95, yy, 18.1, .13)
ball('rojo', W - 1.7, -19, 16.7, 1.45, 1.5, .4)

# ---------------------------------------------------------------- límites (invisibles): donde se acaba el piso
AREAS = [t for t in TOPS] + [p[:4] for p in PUENTES] + [BASE]
xs = sorted({v for a in AREAS for v in (a[0], a[2])}); ys = sorted({v for a in AREAS for v in (a[1], a[3])})
def inside(x, y): return any(a[0] < x < a[2] and a[1] < y < a[3] for a in AREAS)
def limit(x0, y0, x1, y1): LIMITS.append((x0, y0, 0.0, x1, y1, 14.0))
def merged(spans):
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1] + 1e-6: out[-1][1] = max(out[-1][1], b)
        else: out.append([a, b])
    return out
for horizontal, lines, cross in ((True, ys, xs), (False, xs, ys)):
    for v in lines:
        sides = {-1: [], 1: []}
        for a, b in zip(cross, cross[1:]):
            m = (a + b) / 2
            lo = inside(m, v - .01) if horizontal else inside(v - .01, m)
            hi = inside(m, v + .01) if horizontal else inside(v + .01, m)
            if lo != hi: sides[1 if lo else -1].append((a, b))
        for sign, spans in sides.items():
            for a, b in merged(spans):
                p, q = sorted((v, v + sign * .2))
                limit(a, p, b, q) if horizontal else limit(p, a, q, b)

# ---------------------------------------------------------------- apariciones: puntos libres y separados
def free(x, y):
    if not inside(x - 1, y) or not inside(x + 1, y) or not inside(x, y - 1) or not inside(x, y + 1): return False
    return not any(b[0] - .8 < x < b[3] + .8 and b[1] - .8 < y < b[4] + .8 and b[5] > 0.05 and b[2] < 2.0 for b in SOLIDS)
pts = [(x * 1.0, y * 1.0) for x in range(-39, 40) for y in range(-39, 40) if free(x, y)]
spawns = [pts[0]]
while len(spawns) < 32:
    spawns.append(max(pts, key=lambda p: min(math.dist(p, s) for s in spawns)))

# ---------------------------------------------------------------- salida
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = next(o for o in scene.collection.objects if o.type == 'MESH')
bpy.ops.object.convert(target='MESH')
for name, m in MATS.items():                                     # una sola pieza por color
    group = [o for o in scene.collection.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0] == m]
    if not group: continue
    bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]
    if len(group) > 1: bpy.ops.object.join()
    bpy.context.view_layer.objects.active.name = 'Escritorios_' + name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

def to_game(b): return [round(v, 3) for v in (b[0], b[2], -b[4], b[3], b[5], -b[1])]
json.dump(dict(colisiones=[to_game(b) for b in SOLIDS], limites=[to_game(b) for b in LIMITS],
               apariciones=[dict(pos=[round(x, 2), 0.0, round(-y, 2)]) for x, y in spawns]),
          open(f'{OUT}/escritorios.json', 'w'), indent=1)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/OWEscritorios.glb', export_format='GLB', export_apply=True)

sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN')); sun.data.energy = 2.2; sun.rotation_euler = (0.7, 0.35, 0.4); scene.collection.objects.link(sun)
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.8, 0.82, 0.88, 1); bg.inputs['Strength'].default_value = 0.55
cam = bpy.data.objects.new('camara', bpy.data.cameras.new('camara')); scene.collection.objects.link(cam); scene.camera = cam
def aim(pos, target, lens):
    cam.location = pos; cam.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = lens
aim((0, -48, 92), (0, -4, 0), 34)
if PROPIO: bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/OWEscritorios.blend')
scene.render.resolution_x, scene.render.resolution_y = 1400, 900
scene.view_settings.view_transform = 'Standard'
for name, pos, target, lens in (('general', (0, -48, 92), (0, -4, 0), 34), ('centro', (-31, -9, 4.0), (0, 2, 3.0), 18),
                                ('mesas', (-36, 29, 3.0), (10, 35, 2.0), 20), ('arriba', (0, -0.1, 115), (0, 0, 0), 35)):
    if not PROPIO: break
    aim(pos, target, lens); scene.render.filepath = f'{OUT}/vistas/{name}.png'; bpy.ops.render.render(write_still=True)
print('LISTO choques', len(SOLIDS), 'limites', len(LIMITS), 'apariciones', len(spawns),
      'triangulos', sum(len(p.vertices) - 2 for o in scene.collection.objects if o.type == 'MESH' for p in o.data.polygons))
