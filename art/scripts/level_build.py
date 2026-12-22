"""Edificio de Office Warfare: 6 pisos, escaleras, puertas animadas y GLB."""
import json
import math
import os
import struct

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

SRC = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art/scripts/")
ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX, EXP = f"{ROOT}/textures/nivel", f"{ROOT}/export"
for d in (TEX, EXP):
    os.makedirs(d, exist_ok=True)
exec(open(SRC + "level_lib.py").read())

NAMES = ["Mantenimiento", "Contabilidad", "Administración",
         "Recursos Humanos", "IT", "Oficina del Jefe"]
FLOOR_MAT = ["concreto", "loseta_verde", "alfombra_gris", "madera_piso",
             "alfombra_azul", "madera_jefe"]
WALL_MAT = ["pared_mant", "pared_conta", "pared_admin", "pared_rh",
            "pared_it", "pared_jefe"]
doors, spawns, items = [], [], []
# PH = edificio para prop hunt: sin muebles sueltos (los pone el juego al azar)
PH = globals().get("PH", False)
NAME, DATA = ("OWNivelPH", "nivelPH") if PH else ("OWNivel", "nivel")
# VEC = (x, y, z): versión para el Vecindario (ver torre_vecindario_build.py).
VEC = globals().get("VEC")
panes, pane_objs = [], []
if VEC:
    import tempfile
    NAME, DATA, TEX = "OWTorre", "torre", tempfile.mkdtemp()
LOOSE = ["chair", "desk", "cabinet", "shelf", "plant", "water_cooler",
         "printer", "trash", "sofa", "table", "crate", "tp_barricade",
         "wet_floor", "broom", "mop_bucket", "ladder", "barrel", "workbench",
         "paper_pile", "binder_wall", "giant_stamp", "pizza_tower", "rack",
         "cake_table", "pinata", "white_flag", "punching_bag", "stanchion",
         "globe", "crate_monitor", "vending", "lockers", "box_tower",
         "paper_bunker", "whiteboard", "flipped_desk"]
ORIG = {}
scene = bpy.context.scene

# ---------------------------------------------------------------- materiales
PALETTE = {  # color, rugosidad, metal, emision
    "blanco": ((0.82, 0.82, 0.80), 0.55), "papel": ((0.88, 0.87, 0.82), 0.9),
    "negro_mate": ((0.018, 0.018, 0.02), 0.6),
    "plastico_negro": ((0.025, 0.027, 0.03), 0.35),
    "metal": ((0.38, 0.40, 0.43), 0.35, 0.8),
    "metal_oscuro": ((0.09, 0.095, 0.11), 0.45, 0.7),
    "oro": ((0.85, 0.55, 0.12), 0.25, 1.0),
    "madera": ((0.42, 0.22, 0.09), 0.5),
    "madera_oscura": ((0.12, 0.05, 0.022), 0.4),
    "carton": ((0.40, 0.25, 0.11), 0.85), "cinta": ((0.55, 0.40, 0.2), 0.3),
    "rojo": ((0.55, 0.025, 0.018), 0.45), "azul": ((0.025, 0.13, 0.45), 0.45),
    "verde": ((0.03, 0.28, 0.08), 0.5), "amarillo": ((0.85, 0.55, 0.01), 0.45),
    "naranja": ((0.8, 0.2, 0.01), 0.45), "rosa": ((0.82, 0.2, 0.38), 0.5),
    "cafe": ((0.05, 0.018, 0.006), 0.15), "barro": ((0.38, 0.12, 0.05), 0.8),
    "verde_planta": ((0.03, 0.2, 0.035), 0.7), "pasto": ((0.05, 0.35, 0.05), .9),
    "billete": ((0.12, 0.33, 0.12), 0.7), "cable_azul": ((0.01, 0.1, 0.5), 0.4),
    "tela_azul": ((0.03, 0.09, 0.24), 0.95),
    "tela_roja": ((0.35, 0.018, 0.025), 0.9),
    "tela_verde": ((0.025, 0.17, 0.09), 0.95),
    "tela_negra": ((0.02, 0.02, 0.025), 0.95),
    "mampara_gris": ((0.24, 0.26, 0.29), 0.95),
    "mampara_verde": ((0.13, 0.29, 0.19), 0.95),
    "mampara_rosa": ((0.55, 0.27, 0.33), 0.95),
    "alfombra_roja": ((0.30, 0.008, 0.012), 0.98),
    "pared_mant": ((0.50, 0.40, 0.20), 0.9),
    "pared_conta": ((0.35, 0.52, 0.38), 0.9),
    "pared_admin": ((0.50, 0.50, 0.55), 0.9),
    "pared_rh": ((0.72, 0.47, 0.42), 0.9),
    "pared_it": ((0.13, 0.20, 0.33), 0.9),
    "pared_jefe": ((0.19, 0.07, 0.045), 0.75),
    "fachada": ((0.30, 0.32, 0.36), 0.8), "losa": ((0.62, 0.62, 0.60), 0.9),
    "pantalla": ((0.05, 0.1, 0.2), 0.2, 0.0, (0.12, 0.35, 0.8)),
    "pantalla_verde": ((0.02, 0.1, 0.03), 0.2, 0.0, (0.08, 0.55, 0.15)),
    "pantalla_error": ((0.02, 0.03, 0.3), 0.2, 0.0, (0.02, 0.07, 0.9)),
    "luz": ((0.9, 0.9, 0.9), 0.5, 0.0, (1.0, 0.97, 0.9)),
    "luz_calida": ((0.9, 0.7, 0.3), 0.5, 0.0, (1.0, 0.65, 0.2)),
    "led_verde": ((0.0, 0.5, 0.1), 0.3, 0.0, (0.0, 1.0, 0.2)),
    "led_azul": ((0.0, 0.2, 0.8), 0.3, 0.0, (0.0, 0.35, 1.0)),
    "led_rojo": ((0.8, 0.0, 0.0), 0.3, 0.0, (1.0, 0.02, 0.0)),
}
materials = {}


def material(name):
    if name in materials:
        return materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    spec = PALETTE.get(name, ((0.8, 0.8, 0.8), 0.7))
    color, rough = spec[0], spec[1]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    if len(spec) > 2:
        b.inputs["Metallic"].default_value = spec[2]
    if len(spec) > 3:
        b.inputs["Emission Color"].default_value = (*spec[3], 1)
        b.inputs["Emission Strength"].default_value = 1.0
    alpha = {"vidrio": 0.22, "agua": 0.55}.get(name)
    if alpha:
        color = (0.35, 0.6, 0.75) if name == "vidrio" else (0.1, 0.4, 0.7)
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Roughness"].default_value = 0.05
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    if name in textures:
        t = m.node_tree.nodes.new("ShaderNodeTexImage")
        t.image = textures[name]
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])
    m.diffuse_color = (*color, alpha or 1)
    m.use_backface_culling = name == "carteles"
    materials[name] = m
    return m


# ------------------------------------------------------------------ texturas
def save_image(name, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    buf = np.ones((h, w, 4), np.float32)
    buf[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(buf.ravel())
    img.filepath_raw = f"{TEX}/{name}.png"
    img.file_format = "PNG"
    img.save()
    return img


def floor_textures():
    """Colores en sRGB; cada textura cubre 2 x 2 metros."""
    n = 256
    r = np.random.default_rng(3)
    yy, xx = np.mgrid[0:n, 0:n]
    fine = r.random((n, n)).astype(np.float32) - 0.5
    coarse = np.kron(r.random((16, 16)), np.ones((16, 16))) - 0.5

    def col(base, grain=0.06, blot=0.0):
        a = np.ones((n, n, 3), np.float32) * np.array(base, np.float32)
        return a + (fine * grain + coarse * blot)[..., None]

    out = {"concreto": col((0.52, 0.52, 0.50), 0.08, 0.05),
           "alfombra_gris": col((0.40, 0.41, 0.45), 0.13),
           "alfombra_azul": col((0.15, 0.22, 0.36), 0.12)}
    tile = col((0.60, 0.70, 0.62), 0.04)
    tile[((xx // 64 + yy // 64) % 2) == 1] *= 0.86
    tile[(xx % 64 < 2) | (yy % 64 < 2)] *= 0.7
    out["loseta_verde"] = tile
    for name, base in (("madera_piso", (0.70, 0.52, 0.34)),
                       ("madera_jefe", (0.36, 0.19, 0.11))):
        wood = col(base, 0.05)
        shade = r.random((8, 4))
        for j in range(8):
            for i in range(4):
                x0 = (i * 64 + j * 23) % n
                cols = (np.arange(64) + x0) % n
                wood[np.ix_(range(j * 32, j * 32 + 32), cols)] *= \
                    0.85 + 0.3 * shade[j, i]
                wood[j * 32:j * 32 + 32, x0] *= 0.6
            wood[j * 32] *= 0.6
        wood += (np.sin(yy * 1.7 + coarse * 9) * 0.02)[..., None]
        out[name] = wood
    return {k: save_image(k, v) for k, v in out.items()}


SIGNS = {  # nombre: (lineas, fondo, letra)
    "mant_1": ("AQUÍ SE ARREGLA TODO|(menos tu sueldo)", "#f5c518", "#111111"),
    "mant_2": ("ARSENAL DE|ESCOBAS", "#23272e", "#ffb300"),
    "mojado": ("CAMPO|MINADO", "#f5c518", "#111111"),
    "peligro": ("PELIGRO|El trapeador|está cargado", "#c62828", "#ffffff"),
    "conta_1": ("CIERRE DE MES|SIN SOBREVIVIENTES", "#1b5e20", "#ffffff"),
    "conta_2": ("DECLARA...|LA GUERRA", "#eeeeee", "#b71c1c"),
    "conta_3": ("Factura o|muere", "#111111", "#7cff6b"),
    "calc": ("-999,999.00", "#0d2b12", "#7cff6b"),
    "boveda": ("CAJA CHICA|(muy bien armada)", "#37474f", "#ffd54f"),
    "admin_1": ("SU TRÁMITE ESTÁ EN|PROCESO DESDE 1987", "#eeeeee",
                "#1a237e"),
    "admin_2": ("FIRME AQUÍ|O DISPARO", "#1a237e", "#ffffff"),
    "admin_3": ("SALA DE GUERRA|Traiga su propia grapa", "#4e342e",
                "#ffffff"),
    "ventanilla": ("VENTANILLA CERRADA", "#b71c1c", "#ffffff"),
    "denegado": ("DENEGADO", "#ffffff", "#c62828"),
    "turno": ("TURNO|9999", "#ffffff", "#111111"),
    "junta": ("Esta junta pudo ser|UNA GRANADA", "#eeeeee", "#111111"),
    "rh_1": ("SOMOS UNA FAMILIA|(armada)", "#f48fb1", "#4a0d2c"),
    "rh_2": ("TU OPINIÓN|IMPORTA|(se archivará)", "#ffffff", "#c2185b"),
    "rh_3": ("SONRÍE|te están apuntando", "#fff59d", "#222222"),
    "enfermeria": ("ENFERMERÍA|EMOCIONAL", "#ffffff", "#c62828"),
    "empleado": ("EMPLEADO|DEL MES|SE BUSCA", "#d7b98c", "#3e2723"),
    "exempleados": ("PERTENENCIAS DE|EX-COMPAÑEROS", "#8d6e63", "#ffffff"),
    "evaluacion": ("TU|JEFE", "#ffffff", "#111111"),
    "entrevista": ("¿Dónde te ves en|5 segundos?", "#4a148c", "#ffffff"),
    "it_1": ("¿YA PROBASTE APAGAR|Y VOLVER A DISPARAR?", "#0d47a1",
             "#ffffff"),
    "it_2": ("NO TOCAR|NI MIRAR|NI RESPIRAR", "#111111", "#00e676"),
    "it_3": ("Contraseña:|123456", "#fff176", "#111111"),
    "pantalla_0": (":(|ERROR 418|SOY UNA TAZA", "#0b3bd1", "#ffffff"),
    "pantalla_1": ("> sudo rm -rf /rh|> _", "#04140a", "#4dff7c"),
    "servidor": ("EL SERVIDOR|NO SE TOCA", "#b71c1c", "#ffffff"),
    "jefe_puerta": ("EL JEFE|No tocar. Nunca.", "#111111", "#d4af37"),
    "jefe_ante": ("¿TIENE CITA?|¿Y CHALECO?", "#d4af37", "#111111"),
    "secretaria": ("NO ESTÁ", "#ffffff", "#111111"),
    "jefe_placa": ("EL BOSS", "#d4af37", "#111111"),
    "retrato": ("RETRATO OFICIAL|DEL MEJOR JEFE|(pintado por él)", "#6d4c1f",
                "#ffe9a8"),
    "jefe_1": ("LOS AUMENTOS|SON UN MITO", "#d4af37", "#2b0a0a"),
    "panico": ("CUARTO DE PÁNICO|(solo gerentes)", "#c62828", "#ffffff"),
    "baja": ("PB · MANTENIMIENTO", "#f5c518", "#111111"),
    "p1": ("PISO 2 · CONTABILIDAD", "#2e7d32", "#ffffff"),
    "p2": ("PISO 3 · ADMINISTRACIÓN", "#3949ab", "#ffffff"),
    "p3": ("PISO 4 · RECURSOS HUMANOS", "#ad1457", "#ffffff"),
    "p4": ("PISO 5 · IT", "#01579b", "#ffffff"),
    "p5": ("PISO 6 · EL JEFE", "#111111", "#d4af37"),
    "fachada": ("OFFICE WARFARE", "#111111", "#ffcc00"),
    "b1": ("1|MANTENIM.", "#d9dde3", "#111111"),
    "b2": ("2|CONTABIL.", "#d9dde3", "#111111"),
    "b3": ("3|ADMIN.", "#d9dde3", "#111111"),
    "b4": ("4|R. HUMANOS", "#d9dde3", "#111111"),
    "b5": ("5|IT", "#d9dde3", "#111111"),
    "b6": ("6|EL JEFE", "#d4af37", "#111111"),
    "llamar": ("LLAMAR|ASCENSOR", "#2e7d32", "#ffffff"),
    "capacidad": ("CUPO MÁXIMO|6 EMPLEADOS|o 1 jefe", "#eeeeee", "#111111"),
}
if VEC:
    SIGNS["b7"] = ("A|AZOTEA", "#2e7d32", "#ffffff")
CW, CH, COLS = 512, 320, 4
ROWS = math.ceil(len(SIGNS) / COLS)


def srgb(hex_):
    return np.array([int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)],
                    np.float32)


def sign_atlas():
    w, h = CW * COLS, CH * ROWS
    sc = bpy.data.scenes.new("signs")
    cd = bpy.data.cameras.new("sc")
    cd.type, cd.ortho_scale, cd.clip_end = "ORTHO", max(w, h), 5000
    cam = bpy.data.objects.new("sc", cd)
    cam.location = (w / 2, -h / 2, 1000)
    sc.collection.objects.link(cam)
    sc.camera = cam
    made = [cam]
    for n, (text, _, _) in enumerate(SIGNS.values()):
        cx = (n % COLS + 0.5) * CW
        cy = (n // COLS + 0.5) * CH
        cu = bpy.data.curves.new("s", "FONT")
        cu.body = text.replace("|", "\n")
        cu.size, cu.offset = 64, 1.3
        cu.align_x = cu.align_y = "CENTER"
        o = bpy.data.objects.new("s", cu)
        sc.collection.objects.link(o)
        bpy.context.window.scene = sc
        bpy.context.view_layer.update()
        k = min(CW * 0.86 / o.dimensions.x, CH * 0.74 / o.dimensions.y, 1.7)
        o.scale = (k, k, 1)
        o.location = (cx, -cy, 0)
        made.append(o)
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "FLAT"
    sc.display.shading.color_type = "SINGLE"
    sc.display.shading.single_color = (1, 1, 1)
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = f"{TEX}/_signs.png"
    bpy.ops.render.render(write_still=True, scene=sc.name)
    bpy.context.window.scene = scene
    img = bpy.data.images.load(sc.render.filepath, check_existing=False)
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    os.remove(sc.render.filepath)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(sc)
    mask = px.reshape(h, w, 4)[::-1, :, 3]
    rgb = np.zeros((h, w, 3), np.float32)
    for n, (_, bg, fg) in enumerate(SIGNS.values()):
        y0, x0 = n // COLS * CH, n % COLS * CW
        m = mask[y0:y0 + CH, x0:x0 + CW, None]
        cell = srgb(bg) + (srgb(fg) - srgb(bg)) * m
        edge = np.zeros((CH, CW), bool)
        edge[14:22] = edge[-22:-14] = True
        edge[:, 14:22] = edge[:, -22:-14] = True
        edge[:14] = edge[-14:] = False
        edge[:, :14] = edge[:, -14:] = False
        cell[edge] = srgb(fg)
        rgb[y0:y0 + CH, x0:x0 + CW] = cell
    return save_image("carteles", rgb[::-1])


textures = floor_textures()
textures["carteles"] = sign_atlas()


def sign(name, x, y, z, facing, width):
    """Cartel de pared; facing = hacia donde mira. (x, y, z) = centro."""
    n = list(SIGNS).index(name)
    u0, u1 = (n % COLS) / COLS, (n % COLS + 1) / COLS
    v1 = 1 - (n // COLS) / ROWS
    v0 = v1 - 1 / ROWS
    hw, hh = width / 2, width * CH / CW / 2
    right = {"-y": (1, 0), "+y": (-1, 0), "+x": (0, 1), "-x": (0, -1)}[facing]
    z += state["z"]
    pts = [(x + right[0] * sx * hw, y + right[1] * sx * hw, z + sz * hh)
           for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    push("carteles", pts, [(0, 1, 2, 3)],
         [[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]])


def spawn(x, y):
    spawns.append({"piso": state["floor"], "pos": [x, state["z"], -y]})


def item(kind, x, y):
    items.append({"tipo": kind, "piso": state["floor"],
                  "pos": [x, state["z"] + 0.9, -y]})
    cyl("metal_oscuro", x, y, 0, 0.32, 0.03, 16)
    cyl("led_azul" if kind != "m4" else "luz_calida", x, y, 0.03, 0.26,
        0.012, 16)


# ------------------------------------------------------------- arquitectura
def wall(mat, x0, y0, x1, y1, z0=0.0, z1=3.4, t=0.2):
    """Muro recto alineado a un eje."""
    if abs(x1 - x0) > abs(y1 - y0):
        box(mat, (x0 + x1) / 2, y0, z0, abs(x1 - x0), t, z1 - z0, col=True)
    else:
        box(mat, x0, (y0 + y1) / 2, z0, t, abs(y1 - y0), z1 - z0, col=True)


def window_wall(inner, axis, pos, a, b):
    """Fachada con ventanales; axis 'x' corre en x (pos = y)."""
    n = round((b - a) / 3.0)
    step = (b - a) / n

    def seg(mat, u0, u1, z0, z1, t, off=0.0):
        c, w = (u0 + u1) / 2, u1 - u0
        if axis == "x":
            box(mat, c, pos + off, z0, w, t, z1 - z0)
        else:
            box(mat, pos + off, c, z0, t, w, z1 - z0)

    inward = -0.08 if pos > 0 else 0.08
    # La entrada del Vecindario: un vano de la planta baja, en la fachada que da a la calle.
    door = 4 if VEC and state["floor"] == 0 and axis == "x" and pos > 0 else None
    gap = None if door is None else (a + door * step + 0.4, a + (door + 1) * step - 0.4)
    for z0, z1 in ((0.0, 0.9), (2.65, 3.4)):
        for s0, s1 in ([(a, b)] if gap is None or z0 else [(a, gap[0]), (gap[1], b)]):
            seg("fachada", s0, s1, z0, z1, 0.24)
            seg(inner, s0, s1, z0, z1, 0.08, inward * 1.7)
    for i in range(n + 1):
        c = a + i * step
        seg("fachada", max(a, c - 0.4), min(b, c + 0.4), 0.9, 2.65, 0.24)
        seg(inner, max(a, c - 0.4), min(b, c + 0.4), 0.9, 2.65, 0.08,
            inward * 1.7)
    for i in range(n):
        u0, u1 = a + i * step + 0.4, a + (i + 1) * step - 0.4
        if i == door:
            entrance(u0, u1, pos)
            continue
        if VEC:
            pane(axis, pos, u0, u1)
        else:
            seg("vidrio", u0, u1, 0.9, 2.65, 0.03)
        seg("metal_oscuro", (u0 + u1) / 2 - 0.03, (u0 + u1) / 2 + 0.03, 0.9,
            2.65, 0.07)
        seg("metal", u0, u1, 0.9, 0.96, 0.3)
    def hard(u0, u1, z0, z1):
        if axis == "x":
            solid(u0, pos - 0.14, z0, u1, pos + 0.14, z1)
        else:
            solid(pos - 0.14, u0, z0, pos + 0.14, u1, z1)
    if not VEC:
        hard(a, b, 0, 3.4)
        return
    # Con cristales rompibles solo es macizo lo que no es vidrio; el vidrio lo suma el juego mientras siga entero.
    for s0, s1 in ([(a, b)] if gap is None else [(a, gap[0]), (gap[1], b)]):
        hard(s0, s1, 0, 0.9)
    hard(a, b, 2.65, 3.4)
    for i in range(n + 1):
        c = a + i * step
        hard(max(a, c - 0.4), min(b, c + 0.4), 0.9, 2.65)


def pane(axis, pos, u0, u1):
    """Un cristal suelto (su propio objeto) para poder romperlo."""
    c, w, z = (u0 + u1) / 2, u1 - u0, state["z"]
    size = (w, 0.05, 1.75) if axis == "x" else (0.05, w, 1.75)
    centre = (c, pos, 0.0) if axis == "x" else (pos, c, 0.0)
    name = f"Cristal_T{len(panes)}"
    o = door_object(name, (centre[0], centre[1], z + 1.775), [("vidrio", (0, 0, 0), size)])
    pane_objs.append((o, state["floor"]))
    x0, x1 = centre[0] - size[0] / 2, centre[0] + size[0] / 2
    y0, y1 = centre[1] - size[1] / 2, centre[1] + size[1] / 2
    panes.append({"id": f"T{len(panes)}", "caja": [x0, z + 0.9, -y1, x1, z + 2.65, -y0]})


def entrance(u0, u1, pos):
    """Puerta doble de la calle; abre hacia adentro."""
    mid = (u0 + u1) / 2
    box("fachada", mid, pos, 2.3, u1 - u0, 0.24, 0.35, col=True)
    name = "Puerta_Entrada"
    half = (u1 - u0) / 2 - 0.01
    left = door_object(f"{name}_A", (u0, pos, state["z"]), leaf_parts((1, 0), half, "azul"))
    right = door_object(f"{name}_B", (u1, pos, state["z"]), leaf_parts((-1, 0), half, "azul"))
    doors.append({"nombre": name, "piso": 0, "tipo": "doble",
                  "objs": [(left, "rot", math.radians(-95)), (right, "rot", math.radians(95))],
                  "caja": closed_box(u0, pos - 0.08, u1, pos + 0.08), "centro": [mid, 1.1, -pos]})


def slab(mat, x0, y0, x1, y1, collide=True):
    """Losa con acabado de piso arriba y plafon abajo."""
    z = state["z"]
    box("losa", (x0 + x1) / 2, (y0 + y1) / 2, -0.2, x1 - x0, y1 - y0, 0.19)
    pts = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    push(mat, pts, [(0, 1, 2, 3)], [[(p[0] / 2, p[1] / 2) for p in pts]])
    if collide:
        solid(x0, y0, -0.2, x1, y1, 0.0)


def stairs(top_floor):
    """Escalera en U dentro de x 10..15, y 2..10."""
    wm = WALL_MAT[state["floor"]]
    if not top_floor:
        for k in range(10):
            y = 3.6 + k * 0.44
            for xc, z_top, yc in (
                    (11.25, (k + 1) * 0.18, y + 0.22),
                    (13.75, 1.8 + (k + 1) * 0.18, 8.0 - k * 0.44 - 0.22)):
                box("losa", xc, yc, z_top - 0.26, 2.3, 0.44, 0.26)
                box("metal_oscuro", xc, yc, z_top, 2.3, 0.44, 0.012)
                solid(xc - 1.15, yc - 0.22, z_top - 0.3, xc + 1.15,
                      yc + 0.22, z_top)
        box("losa", 12.5, 8.95, 1.6, 4.8, 1.9, 0.2, col=True)   # descanso
        box("metal", 12.5, 5.8, 0.0, 0.12, 4.4, 3.4)            # nucleo
        solid(12.43, 3.6, 0, 12.57, 8.0, 3.6)
    else:
        for x0, x1, y in ((10.1, 12.5, 3.6),):
            box("metal", (x0 + x1) / 2, y, 1.0, x1 - x0, 0.07, 0.07)
            for i in range(7):
                box("metal", x0 + i * (x1 - x0) / 6, y, 0, 0.05, 0.05, 1.0)
            solid(x0, y - 0.05, 0, x1, y + 0.05, 1.1)
        box("metal", 12.5, 5.8, 0.0, 0.07, 4.4, 1.05, col=True)
    sign(["baja", "p1", "p2", "p3", "p4", "p5"][state["floor"]], 12.5, 2.12,
         2.55, "+y", 2.0)
    box(wm, 12.5, 2.08, 0, 4.8, 0.02, 0.0)


# ------------------------------------------------------------------- puertas
def door_object(name, hinge, verts_faces):
    """verts_faces: [(material, centro relativo, tamano)]."""
    bm = bmesh.new()
    mats = []
    for mat, c, s in verts_faces:
        if mat not in mats:
            mats.append(mat)
        res = bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=s, verts=res["verts"])
        bmesh.ops.translate(bm, vec=c, verts=res["verts"])
        for f in {f for v in res["verts"] for f in v.link_faces}:
            f.material_index = mats.index(mat)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(material(m))
    o = bpy.data.objects.new(name, me)
    o.location = hinge
    scene.collection.objects.link(o)
    return o


def leaf_parts(along, length, mat, glass=True, h=2.3):
    """Piezas de una hoja que sale de la bisagra en la direccion along."""
    dx, dy = along
    ax = abs(dx)

    def c(u, z, off=0.0):
        return (dx * u + (0 if ax else off), dy * u + (off if ax else 0), z)

    def s(w, t, height):
        return (w, t, height) if ax else (t, w, height)

    parts = []
    mid = length / 2
    if glass:
        parts += [(mat, c(mid, 0.65), s(length, 0.07, 1.3)),
                  (mat, c(mid, h - 0.15), s(length, 0.07, 0.3)),
                  (mat, c(0.1, 1.65), s(0.2, 0.07, 0.7)),
                  (mat, c(length - 0.1, 1.65), s(0.2, 0.07, 0.7)),
                  ("vidrio", c(mid, 1.65), s(length - 0.4, 0.025, 0.7))]
    else:
        parts += [(mat, c(mid, h / 2), s(length, 0.07, h))]
    for off in (-0.07, 0.07):
        parts.append(("oro" if mat == "madera_oscura" else "metal",
                      c(length - 0.14, 1.05, off), s(0.16, 0.05, 0.05)))
    return parts


def closed_box(x0, y0, x1, y1, h=2.3):
    z = state["z"]
    return [min(x0, x1), z, -max(y0, y1), max(x0, x1), z + h, -min(y0, y1)]


def swing_door(label, hx, hy, along, length, angle, mat, glass=True):
    name = f"Puerta_P{state['floor'] + 1}_{label}"
    o = door_object(name, (hx, hy, state["z"]),
                    leaf_parts(along, length, mat, glass))
    ex, ey = hx + along[0] * length, hy + along[1] * length
    pad = 0.07
    doors.append({
        "nombre": name, "piso": state["floor"], "tipo": "abatible",
        "objs": [(o, "rot", math.radians(angle))],
        "caja": closed_box(hx - pad * abs(along[1]), hy - pad * abs(along[0]),
                           ex + pad * abs(along[1]), ey + pad * abs(along[0])),
        "centro": [(hx + ex) / 2, state["z"] + 1.1, -(hy + ey) / 2]})


def elevator():
    f = state["floor"]
    name = f"Ascensor_P{f + 1}"
    objs = []
    for label, y0, y1, d in (("A", -1.0, 0.0, -1), ("B", 0.0, 1.0, 1)):
        o = door_object(f"{name}_{label}", (12.0, (y0 + y1) / 2, state["z"]), [
            ("metal", (0, 0, 1.2), (0.08, 0.99, 2.4)),
            ("metal_oscuro", (-0.045, -d * 0.45, 1.2), (0.01, 0.04, 2.3))])
        objs.append((o, "slide", d * 0.93))
    doors.append({"nombre": name, "piso": f, "tipo": "corrediza",
                  "objs": objs, "caja": closed_box(11.93, -1.0, 12.07, 1.0,
                                                   2.4),
                  "centro": [12.0, state["z"] + 1.1, 0.0]})
    wall("metal_oscuro", 12.0, -2.0, 12.0, -1.0)
    wall("metal_oscuro", 12.0, 1.0, 12.0, 2.0)
    box("metal_oscuro", 12.0, 0, 2.4, 0.2, 2.0, 1.0)
    shaft_floor()


def shell(n):
    """Estructura comun de un piso."""
    set_floor(n)
    wm, fm = WALL_MAT[n], FLOOR_MAT[n]
    top = n == 5
    slab(fm, -15, -10, 10, 10)
    if n == 0:
        slab(fm, 10, -10, 15, 2)
    else:                       # hueco del ascensor: sin losa visible
        slab(fm, 10, -10, 15, -2)
        slab(fm, 10, -2, 12, 2)
        solid(12, -2, -0.2, 15, 2, 0.0)   # piso invisible bajo la cabina
    if n == 0:
        slab("concreto", 10, 2, 15, 10)
    else:
        slab("concreto", 10, 2, 15, 3.6)
    window_wall(wm, "x", -10, -15, 15)
    window_wall(wm, "x", 10, -15, 15)
    window_wall(wm, "y", -15, -10, 10)
    window_wall(wm, "y", 15, -10, 2)
    wall("fachada", 15, 2, 15, 10, t=0.24)
    if n:                       # canto de losa visible por fuera
        for y in (-10, 10):
            box("losa", 0, y, -0.2, 30.4, 0.3, 0.2)
        for x in (-15, 15):
            box("losa", x, 0, -0.2, 0.3, 20.4, 0.2)

    # muro del nucleo (x = 10) con sus huecos
    for y0, y1 in ((-10, -5.0), (-3.8, -1.6), (1.6, 2.2), (3.4, 10)):
        wall(wm, 10, y0, 10, y1)
    for y0, y1, z0 in ((-5.0, -3.8, 2.3), (2.2, 3.4, 2.3), (-1.6, 1.6, 2.7)):
        box(wm, 10, (y0 + y1) / 2, z0, 0.2, y1 - y0, 3.4 - z0)
    wall(wm, 10.1, -2.0, 15, -2.0)
    wall(wm, 10.1, 2.0, 15, 2.0)
    swing_door("Escalera", 10, 3.4, (0, -1), 1.2, 95, "azul")
    swing_door("Cuarto", 10, -5.0, (0, 1), 1.2, -95, "madera")
    elevator()
    stairs(top and not VEC)

    if not top:
        # oficina privada (esquina noroeste)
        for x0, x1 in ((-15, -11.0), (-9.8, -8.9)):
            wall(wm, x0, 3, x1, 3, 0, 1.1, 0.16)
            box("vidrio", (x0 + x1) / 2, 3, 1.1, x1 - x0, 0.04, 1.5)
            box(wm, (x0 + x1) / 2, 3, 2.6, x1 - x0, 0.16, 0.8)
            solid(x0, 2.92, 1.1, x1, 3.08, 3.4)
        box(wm, -10.4, 3, 2.3, 1.2, 0.16, 1.1)
        wall(wm, -9, 3.08, -9, 10)
        swing_door("Oficina", -11.0, 3, (1, 0), 1.2, 95, "madera")
    else:
        # muro del despacho con puerta doble
        wall(wm, -3, -10, -3, -1.4)
        wall(wm, -3, 1.4, -3, 10)
        box(wm, -3, 0, 2.7, 0.2, 2.8, 0.7)
        for y in (-1.45, 1.45):
            box("oro", -2.88, y, 0, 0.06, 0.12, 2.75)
        box("oro", -2.88, 0, 2.62, 0.06, 3.0, 0.14)
        name = "Puerta_P6_Jefe"
        a = door_object(f"{name}_A", (-3, -1.4, state["z"]), leaf_parts(
            (0, 1), 1.39, "madera_oscura", False, 2.65))
        b = door_object(f"{name}_B", (-3, 1.4, state["z"]), leaf_parts(
            (0, -1), 1.39, "madera_oscura", False, 2.65))
        doors.append({
            "nombre": name, "piso": n, "tipo": "doble",
            "objs": [(a, "rot", math.radians(95)),
                     (b, "rot", math.radians(-95))],
            "caja": closed_box(-3.08, -1.4, -2.92, 1.4, 2.65),
            "centro": [-3.0, state["z"] + 1.1, 0.0]})

    for x in (-11, -5, 1, 7):
        for y in (-6, 0, 6):
            lamp_panel(x, y)
    lamp_panel(12.5, -6)
    for x, y in ((8.2, -1), (-8, -5), (-1, 6), (7.5, -5)):
        spawn(x, y)


# ------------------------------------------------------------------- armado
exec(open(SRC + "level_floors.py").read())
exec(open(SRC + "level_elevator.py").read())
exec(open(SRC + "level_cover.py").read())
for _n in LOOSE:
    ORIG[_n] = globals()[_n]
    if PH:
        globals()[_n] = lambda *a, **k: None
if PH:                          # de las coberturas solo quedan las columnas
    PLAN = ["pilar", "pilar", "pilar"]

DECOR = [floor_maintenance, floor_accounting, floor_admin, floor_hr,
         floor_it, floor_boss]
for n, decorate in enumerate(DECOR):
    shell(n)
    decorate()
item_floors = [(0, "pistola", 6.5, 0.5), (1, "pistola", -5, 3),
               (2, "m4", 8.0, 2.0), (3, "pistola", 3.5, 5.5),
               (4, "m4", 2.0, 0.0)]
for n, kind, x, y in item_floors:
    set_floor(n)
    item(kind, x, y)
covers = add_covers()
cabin()
set_floor(6)                                   # azotea (grupo aparte)
if not VEC:
    slab("concreto", -15, -10, 15, 10, collide=False)
    for x, y in ((-9, -4), (-3, 5), (6, -5)):
        box("metal", x, y, 0, 2.4, 1.8, 1.0)
        cyl("metal_oscuro", x, y, 1.0, 0.7, 0.15, 14)
    box("metal_oscuro", 0, -10.1, 0.0, 12, 0.2, 2.2)
    sign("fachada", 0, -10.22, 1.1, "-y", 3.4)
    cyl("metal", 12, 7, 0, 0.08, 3.5, 8)
    ball("led_rojo", 12, 7, 3.55, 0.14)
else:
    # Azotea transitable con helipuerto. Hueco de la escalera: x 10..15, y 3.6..10.
    slab("concreto", -15, -10, 10, 10)
    slab("concreto", 10, -10, 15, -2)
    slab("concreto", 10, -2, 12, 2)
    solid(12, -2, -0.2, 15, 2, 0.0)
    slab("concreto", 10, 2, 15, 3.6)
    for y in (-10, 10):
        wall("fachada", -15.12, y, 15.12, y, 0, 1.1, 0.24)
    for x in (-15, 15):
        wall("fachada", x, -10, x, 10, 0, 1.1, 0.24)
    wall("metal", 10.0, 3.6, 12.45, 3.6, 0, 1.05, 0.08)      # barandal (el segundo tramo llega por x 12.5..15)
    wall("metal", 10.0, 3.6, 10.0, 10.0, 0, 1.05, 0.08)
    elevator()                                                # caseta del elevador
    wall("pared_admin", 12.1, -2.0, 15.0, -2.0)
    wall("pared_admin", 12.1, 2.0, 15.0, 2.0)
    wall("pared_admin", 15.0, -2.0, 15.0, 2.0)
    box("losa", 13.5, 0, 3.4, 3.2, 4.2, 0.2, col=True)
    for i in range(48):                                       # círculo y la H del helipuerto
        ang = i / 48 * math.tau
        box("amarillo", -3 + math.cos(ang) * 8.6, math.sin(ang) * 8.6, 0.0, 0.9, 0.35, 0.012, rz=math.degrees(ang) + 90)
    for dx in (-2.2, 2.2):
        box("blanco", -3 + dx, 0, 0.0, 0.9, 6.0, 0.014)
    box("blanco", -3, 0, 0.0, 3.6, 0.9, 0.014)
    sign("fachada", -3, 10.14, -0.9, "+y", 6.0)


# ------------------------------------------------------------ crear objetos
roots = []
level = bpy.data.objects.new("Edificio", None)
scene.collection.objects.link(level)
for n, name in enumerate([*NAMES, "Azotea"]):
    e = bpy.data.objects.new(f"Piso{n + 1}" if n < 6 else "Azotea", None)
    scene.collection.objects.link(e)
    e.parent = level
    roots.append(e)

cab = bpy.data.objects.new("Cabina", None)
scene.collection.objects.link(cab)
cab.parent = level
for o, floor in pane_objs:
    o.parent = roots[floor]
if VEC:
    level.location = VEC
for label, y in (("A", -0.5), ("B", 0.5)):
    leaf = door_object(f"Cabina_Puerta_{label}", (12.15, y, 0.0), [
        ("metal", (0, 0, 1.205), (0.04, 1.0, 2.41)),
        ("metal_oscuro", (0.025, (0.45 if y < 0 else -0.45), 1.2),
         (0.01, 0.04, 2.3))])
    leaf.parent = cab

for (floor, mat), (verts, faces, uvs, smooth) in buckets.items():
    if not faces:
        continue
    tag = (f"Cabina_{mat}" if floor == "cab" else
           f"P{floor + 1}_{mat}" if floor < 6 else f"Azotea_{mat}")
    me = bpy.data.meshes.new(tag)
    me.from_pydata(verts, [], faces)
    me.materials.append(material(mat))
    if mat in textures:
        layer = me.uv_layers.new(name="UVMap")
        k = 0
        for f, uv in zip(faces, uvs):
            for i in range(len(f)):
                layer.data[k].uv = uv[i] if uv else (0, 0)
                k += 1
    for p, s in zip(me.polygons, smooth):
        p.use_smooth = s
    me.update()
    o = bpy.data.objects.new(tag, me)
    scene.collection.objects.link(o)
    o.parent = cab if floor == "cab" else roots[floor]


# -------------------------------------------------------------- animaciones
scene.render.fps = 30
rest = {}


def nla(o, clip, keys, path):
    ad = o.animation_data_create()
    act = bpy.data.actions.new(f"{clip}__{o.name}")
    ad.action = act
    o.rotation_mode = "XYZ"
    for frame, value in keys:
        if path == "location":
            o.location = value
        else:
            o.rotation_euler = value
        o.keyframe_insert(path, frame=frame)
    slot = ad.action_slot
    track = ad.nla_tracks.new()
    track.name = clip
    strip = track.strips.new(clip, 0, act)
    strip.action_slot = slot
    strip.extrapolation = "NOTHING"
    ad.action = None


for d in doors:
    for o, kind, amount in d["objs"]:
        home = o.location.copy()
        rest[o.name] = home
        o.parent = roots[d["piso"]]
        dur = 20 if kind == "rot" else 26
        if kind == "rot":
            a, b, path = (0, 0, 0), (0, 0, amount), "rotation_euler"
        else:
            a = tuple(home)
            b, path = tuple(home + Vector((0, amount, 0))), "location"
        nla(o, f"{d['nombre']}_Abrir", [(0, a), (dur, b)], path)
        nla(o, f"{d['nombre']}_Cerrar", [(0, b), (dur, a)], path)


def to_rest():
    for d in doors:
        for o, _, _ in d["objs"]:
            o.location, o.rotation_euler = rest[o.name], (0, 0, 0)


scene.frame_set(-10)
to_rest()
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT")
for o in scene.collection.all_objects:
    if o.type in {"MESH", "EMPTY"}:
        o.select_set(True)
path = f"{EXP}/{NAME}.glb"
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", use_selection=True,
    export_apply=True, export_yup=True, export_animations=True,
    export_animation_mode="NLA_TRACKS", export_image_format="WEBP",
    export_image_quality=88, export_extras=False,
    export_optimize_animation_size=True,
    export_optimize_animation_keep_anim_object=True)


def fix_rest_pose():
    """Deja todas las puertas cerradas en la pose por defecto."""
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    for node in doc["nodes"]:
        v = rest.get(node.get("name"))
        if v is not None:
            floor_z = roots[0].location.z
            node["translation"] = [v.x, v.z - floor_z, -v.y]
            node.pop("rotation", None)
            node.pop("scale", None)
    js = json.dumps(doc, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    tail = data[20 + n:]
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 20 + len(js) + len(tail)))
        f.write(struct.pack("<I4s", len(js), b"JSON") + js + tail)
    return len(doc.get("animations", []))


n_clips = fix_rest_pose()
for d in doors:
    for o, _, _ in d["objs"]:
        for tr in o.animation_data.nla_tracks:
            tr.mute = True
scene.frame_set(0)
to_rest()

data = {
    "pisos": [{"numero": i + 1, "nombre": n, "y": i * FH,
               "nodo": f"Piso{i + 1}"} for i, n in enumerate(NAMES)],
    # cajas [minX, minY, minZ, maxX, maxY, maxZ] en coordenadas de three.js
    "colisiones": [[c[0], c[2], -c[4], c[3], c[5], -c[1]] for c in colliders],
    "puertas": [{k: d[k] for k in ("nombre", "piso", "tipo", "caja",
                                   "centro")} for d in doors],
    "apariciones": spawns,
    "objetos": items,
    "ascensor": elevator_data(),
}
if VEC:
    cx, cy, dz = VEC

    def at(p):
        return [round(p[0] + cx, 3), round(p[1] + dz, 3), round(p[2] - cy, 3)]

    def boxed(b):
        return at(b[:3]) + at(b[3:])

    data["colisiones"] = [boxed(b) for b in data["colisiones"]]
    for d in data["puertas"]:
        d["caja"], d["centro"] = boxed(d["caja"]), at(d["centro"])
    data["apariciones"] = [{**a, "pos": at(a["pos"])} for a in data["apariciones"]]
    lift = data["ascensor"]
    i = lift["interior"]
    lift["interior"] = [round(i[0] + cx, 3), round(i[1] - cy, 3), round(i[2] + cx, 3), round(i[3] - cy, 3)]
    for b in lift["botones"]:
        b["pos"] = at(b["pos"])
    lift["pisos"] = [{"y": round(n * FH + dz, 3)} for n in range(7)]
    data["cristales"] = [{"id": c["id"], "caja": boxed(c["caja"])} for c in panes]
    data["luces"] = [{"pos": at([x, n * FH + 3.2, -y]), "tipo": "interior"} for n in range(6)
                     for x, y in [(x, y) for x in (-11, -5, 1, 7) for y in (-6, 0, 6)] + [(12.5, -6)]]
    data["helicoptero"] = {"x": cx - 3, "y": round(6 * FH + dz, 3), "z": cy, "yaw": round(math.pi / 2, 5)}
with open(f"{EXP}/{DATA}.json", "w") as f:
    json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
bpy.ops.object.select_all(action="DESELECT")
if not VEC:          # el .blend guardaría rutas personales
    bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/{NAME}.blend")
result = {
    "kb": os.path.getsize(path) // 1024, "clips": n_clips,
    "puertas": len(doors), "colisiones": len(colliders),
    "coberturas": covers,
    "mallas": sum(1 for o in scene.collection.all_objects if o.type == "MESH"),
    "tris": sum(sum(len(p.vertices) - 2 for p in o.data.polygons)
                for o in scene.collection.all_objects if o.type == "MESH"),
}
