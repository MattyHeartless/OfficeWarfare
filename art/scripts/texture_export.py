"""UVs, grabados, horneado PBR y exportacion FBX de la OW-2000.

Ejecutar despues de build_ow2000.py en la misma sesion de Blender.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = __import__("os").path.expanduser("~/Documents/codeprojects/OfficeWarfare/art")
TEX = f"{ROOT}/textures"
EXP = f"{ROOT}/export"
for d in (TEX, EXP, f"{ROOT}/blender"):
    os.makedirs(d, exist_ok=True)

S, OX, OY = 0.0986e-3, 950.0, 700.0
W, H = 2520, 1467
SIZE = 2048
NAMES = ["Slide", "Barrel", "Frame", "SlideRelease", "MagRelease", "Trigger",
         "Hammer", "Magazine"]
parts = [bpy.data.objects[n] for n in NAMES]


# ------------------------------------------------------- textos como mascara
def text_mask():
    sc = bpy.data.scenes.new("OW_text")
    mat_cam = bpy.data.cameras.new("tc")
    mat_cam.type = "ORTHO"
    mat_cam.ortho_scale = W
    cam = bpy.data.objects.new("tc", mat_cam)
    cam.location = (W / 2, -H / 2, 1000)
    mat_cam.clip_end = 5000
    sc.collection.objects.link(cam)
    sc.camera = cam
    items = [  # texto, x centro, y centro, alto px, ancho maximo
        ("OFFICE WARFARE", 745, 383, 29, 235),
        ("ARMS CO.", 745, 413, 25, 120),
        ("MADE IN THE OFFICE", 745, 442, 22, 190),
        ("OW   .40 S&W", 1368, 143, 36, 232),
        ("NO. 000-2000", 1368, 180, 25, 200),
        ("OW", 664, 1035, 66, 120),
        ("OW-2000", 664, 1108, 40, 160),
    ]
    made = [cam]
    for body, x, y, size, maxw in items:
        cu = bpy.data.curves.new(body, "FONT")
        cu.body = body
        cu.size = size * 1.25
        cu.align_x, cu.align_y = "CENTER", "CENTER"
        cu.offset = size * 0.012
        o = bpy.data.objects.new(body, cu)
        o.location = (x, -y, 0)
        sc.collection.objects.link(o)
        bpy.context.window.scene = sc
        bpy.context.view_layer.update()
        if o.dimensions.x > maxw:
            o.scale.x = maxw / o.dimensions.x
        made.append(o)
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "FLAT"
    sc.display.shading.color_type = "SINGLE"
    sc.display.shading.single_color = (1, 1, 1)
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = f"{TEX}/_text.png"
    bpy.ops.render.render(write_still=True, scene=sc.name)
    img = bpy.data.images.load(sc.render.filepath, check_existing=False)
    px = np.empty(W * H * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    os.remove(sc.render.filepath)
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(sc)
    return px.reshape(H, W, 4)[::-1, :, 3].copy()   # fila 0 = arriba


# ------------------------------------------------------------ mascara lateral
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def segment(a, b, width, soft=3.0):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((xx - ax) * dx + (yy - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    d = np.hypot(xx - ax - t * dx, yy - ay - t * dy)
    return np.clip((width / 2 - d) / soft + 0.5, 0, 1)


def polyline(pts, width):
    m = np.zeros((H, W), np.float32)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        m = np.maximum(m, segment(a, b, width))
    return m


def inside(pts):
    m = np.zeros((H, W), bool)
    for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
        if ay == by:
            continue
        cross = ((ay > yy) != (by > yy)) & \
            (xx < (bx - ax) * (yy - ay) / (by - ay) + ax)
        m ^= cross
    return m.astype(np.float32)


panel = [(612, 972), (722, 972), (778, 1146), (540, 1146)]
grooves = np.zeros((H, W), np.float32)
# ranuras inclinadas del grip, en rombo como en la referencia
area = inside([(705, 672), (872, 668), (928, 718), (846, 960), (800, 968),
               (735, 964), (622, 964), (640, 860)])
for col in range(-2, 9):
    x0 = 700 + col * 47
    for k in range(-1, 5):
        y0 = 668 + k * 100 + (col % 2) * 48
        grooves = np.maximum(grooves, segment((x0 - (y0 - 668) * 0.27, y0),
                                              (x0 - (y0 + 74 - 668) * 0.27,
                                               y0 + 74), 17))
grooves *= area
# marcas bajo el panel
for i in range(9):
    x = 548 + i * 27
    grooves = np.maximum(grooves, segment((x + 12, 1163), (x, 1203), 11))
grooves = np.maximum(grooves, polyline(panel, 8))
grooves = np.maximum(grooves, segment((592, 1073), (746, 1073), 6))
# lineas de separacion del lomo intercambiable y del cargador
back_seam = [(570, 585), (640, 700), (622, 820), (560, 960), (505, 1090),
             (480, 1200), (485, 1330)]
for a, b in zip(back_seam, back_seam[1:]):
    grooves = np.maximum(grooves, segment(a, b, 7))

stipple = np.maximum(
    inside([(560, 640), (625, 700), (608, 820), (548, 955), (492, 1085),
            (465, 1200), (470, 1350), (340, 1350), (360, 1150), (470, 950),
            (540, 750)]),
    inside([(985, 850), (1060, 800), (975, 975), (930, 1120), (920, 1330),
            (840, 1320), (850, 1120), (900, 980)]))

text = text_mask()


def to_image(name, rgb):
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, W, H, alpha=True, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    buf = np.ones((H, W, 4), np.float32)
    buf[..., :3] = rgb[::-1]
    img.pixels.foreach_set(buf.ravel())
    img.pack()
    return img


detail = to_image("OW_detail", np.dstack([grooves, text, stipple]))


# ------------------------------------------------------------------------ UVs
bpy.context.window.scene = bpy.data.scenes["Scene"]
for o in parts:
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name="UVMap")
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003,
                         area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
bpy.ops.object.mode_set(mode="OBJECT")


# --------------------------------------------------------- nodos para hornear
def setup(mat):
    nt = mat.node_tree
    old = nt.nodes.get("Principled BSDF")
    color = tuple(mat.diffuse_color)
    metal = old.inputs["Metallic"].default_value
    rough = old.inputs["Roughness"].default_value
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new

    def math_(op, a, b=None):
        n = N("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L(v, n.inputs[i])
        return n.outputs[0]

    geo = N("ShaderNodeNewGeometry")
    sep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], sep.inputs[0])
    nsep = N("ShaderNodeSeparateXYZ")
    L(geo.outputs["True Normal"], nsep.inputs[0])
    u = math_("DIVIDE", math_("ADD", math_("DIVIDE", sep.outputs["X"], S), OX), W)
    v = math_("SUBTRACT", 1.0, math_(
        "DIVIDE", math_("SUBTRACT", OY, math_("DIVIDE", sep.outputs["Z"], S)), H))
    comb = N("ShaderNodeCombineXYZ")
    L(u, comb.inputs["X"])
    L(v, comb.inputs["Y"])
    tex = N("ShaderNodeTexImage")
    tex.image = detail
    tex.extension = "CLIP"
    L(comb.outputs[0], tex.inputs["Vector"])
    ch = N("ShaderNodeSeparateColor")
    L(tex.outputs["Color"], ch.inputs[0])

    side = math_("GREATER_THAN", math_("ABSOLUTE", nsep.outputs["Y"]), 0.35)
    right = math_("LESS_THAN", nsep.outputs["Y"], -0.8)
    poly = 1.0 if mat.name == "M_Polymer" else 0.0
    groove = math_("MULTIPLY", math_("MULTIPLY", ch.outputs[0], side), poly)
    ink = math_("MULTIPLY", ch.outputs[1], right)
    stip = math_("MULTIPLY", ch.outputs[2], poly)

    def noise(kind, scale):
        n = N(kind)
        n.inputs["Scale"].default_value = scale
        L(geo.outputs["Position"], n.inputs["Vector"])
        return n.outputs[0]

    grain = noise("ShaderNodeTexNoise", 2600.0 if poly else 5200.0)
    dots = math_("SUBTRACT", 1.0, noise("ShaderNodeTexVoronoi", 1100.0))
    height = math_("SUBTRACT", math_("MULTIPLY", grain,
                                     0.22 if poly else 0.04),
                   math_("MULTIPLY", groove, 1.0))
    height = math_("ADD", height, math_("MULTIPLY", math_("MULTIPLY", dots, stip),
                                        1.1))
    height = math_("SUBTRACT", height, math_("MULTIPLY", ink, 0.45))
    bump = N("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = 0.00045
    L(height, bump.inputs["Height"])

    # color: variacion suave, desgaste en cantos y grabados claros
    var = noise("ShaderNodeTexNoise", 90.0)
    gain = math_("ADD", 0.82, math_("MULTIPLY", var, 0.36))
    gain = math_("SUBTRACT", gain, math_("MULTIPLY", groove, 0.35))
    base = N("ShaderNodeVectorMath")
    base.operation = "SCALE"
    base.inputs[0].default_value = color[:3]
    L(gain, base.inputs["Scale"])
    bev = N("ShaderNodeBevel")
    bev.inputs["Radius"].default_value = 0.0007
    bev.samples = 8
    dot = N("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    L(bev.outputs[0], dot.inputs[0])
    L(geo.outputs["Normal"], dot.inputs[1])
    edge = math_("MINIMUM", 1.0, math_(
        "MULTIPLY", math_("SUBTRACT", 1.0, dot.outputs["Value"]), 7.0))
    edge = math_("MULTIPLY", edge, 0.25 if poly else 0.65)
    worn = N("ShaderNodeMix")
    worn.data_type = "RGBA"
    L(edge, worn.inputs["Factor"])
    L(base.outputs[0], worn.inputs["A"])
    worn.inputs["B"].default_value = (0.05, 0.05, 0.055, 1) if poly else \
        (0.20, 0.20, 0.21, 1)
    marked = N("ShaderNodeMix")
    marked.data_type = "RGBA"
    L(math_("MULTIPLY", ink, 0.9), marked.inputs["Factor"])
    L(worn.outputs["Result"], marked.inputs["A"])
    marked.inputs["B"].default_value = (0.11, 0.11, 0.115, 1)

    metal_v = N("ShaderNodeValue")
    metal_v.outputs[0].default_value = metal
    rough_n = math_("ADD", rough - 0.07, math_("MULTIPLY", var, 0.14))

    bsdf = N("ShaderNodeBsdfPrincipled")
    L(marked.outputs["Result"], bsdf.inputs["Base Color"])
    L(metal_v.outputs[0], bsdf.inputs["Metallic"])
    L(rough_n, bsdf.inputs["Roughness"])
    L(bump.outputs[0], bsdf.inputs["Normal"])
    emit = N("ShaderNodeEmission")
    out = N("ShaderNodeOutputMaterial")
    target = N("ShaderNodeTexImage")
    target.name = "BAKE"
    return dict(nt=nt, bsdf=bsdf, emit=emit, out=out, target=target,
                color=marked.outputs["Result"], metal=metal_v.outputs[0])


mats = {s.material for o in parts for s in o.material_slots}
graphs = [setup(m) for m in mats]


def new_map(name, data):
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=True)
    if data:
        img.colorspace_settings.name = "Non-Color"
    return img


def bake(name, kind, source=None, data=True, samples=8):
    img = new_map(name, data)
    for g in graphs:
        nt = g["nt"]
        if source:
            nt.links.new(g[source], g["emit"].inputs["Color"])
            nt.links.new(g["emit"].outputs[0], g["out"].inputs["Surface"])
        else:
            nt.links.new(g["bsdf"].outputs[0], g["out"].inputs["Surface"])
        g["target"].image = img
        nt.nodes.active = g["target"]
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.bake(type=kind, margin=8, use_clear=True)
    img.filepath_raw = f"{TEX}/{name}.png"
    img.file_format = "PNG"
    img.save()
    return img


scene = bpy.context.scene
scene.render.engine = "CYCLES"
bpy.ops.object.select_all(action="DESELECT")
for o in parts:
    o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]

albedo = bake("OW2000_Albedo", "EMIT", "color", data=False)
metal = bake("OW2000_Metallic", "EMIT", "metal", samples=1)
rough = bake("OW2000_Roughness", "ROUGHNESS", samples=1)
normal = bake("OW2000_Normal", "NORMAL")
ao = bake("OW2000_AO", "AO", samples=48)


def pixels(img):
    a = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)


ms = new_map("OW2000_MetallicSmoothness", True)
buf = pixels(metal).copy()
buf[..., 3] = 1.0 - pixels(rough)[..., 0]
ms.pixels.foreach_set(buf.ravel())
ms.filepath_raw = f"{TEX}/OW2000_MetallicSmoothness.png"
ms.file_format = "PNG"
ms.save()


# ------------------------------------------------------------- material final
final = bpy.data.materials.get("OW2000_Mat") or \
    bpy.data.materials.new("OW2000_Mat")
final.use_nodes = True
nt = final.node_tree
nt.nodes.clear()
bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(bsdf.outputs[0], out.inputs["Surface"])
for img, socket in ((albedo, "Base Color"), (metal, "Metallic"),
                    (rough, "Roughness"), (normal, "Normal")):
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    if socket == "Normal":
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs[0], bsdf.inputs["Normal"])
    else:
        nt.links.new(t.outputs["Color"], bsdf.inputs[socket])
for o in parts:
    o.data.materials.clear()
    o.data.materials.append(final)
    for p in o.data.polygons:
        p.material_index = 0
scene.render.engine = "BLENDER_EEVEE"


# ------------------------------------------------------- jerarquia y exportar
col = bpy.data.collections["OW_Pistol"]


def empty(name, loc):
    o = bpy.data.objects.get(name)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.01
    o.location = loc
    col.objects.link(o)
    return o


root = empty("OW2000", (0, 0, 0))
muzzle = empty("Muzzle", ((2146 - OX) * S, 0, (OY - 148) * S))
eject = empty("EjectPort", ((1368 - OX) * S, -0.0145, (OY - 130) * S))
bpy.context.view_layer.update()
for o in parts + [muzzle, eject]:
    o.parent = root
bpy.context.view_layer.update()

# exportar con la boca hacia -Y (= +Z adelante en Unity) y luego deshacer
rot = Matrix.Rotation(-math.pi / 2, 4, "Z")
kids = parts + [muzzle, eject]


def turn(m):
    for o in kids:
        if o.type == "MESH":
            o.data.transform(m)
        o.location = m @ o.location
    bpy.context.view_layer.update()


turn(rot)
bpy.ops.object.select_all(action="DESELECT")
for o in kids + [root]:
    o.select_set(True)
bpy.ops.export_scene.fbx(
    filepath=f"{EXP}/OW2000.fbx", use_selection=True, path_mode="STRIP",
    apply_scale_options="FBX_SCALE_ALL", axis_forward="-Z", axis_up="Y",
    use_tspace=False, mesh_smooth_type="OFF", object_types={"MESH", "EMPTY"})
turn(rot.inverted())

cut = bpy.data.collections.get("OW_Cutters")
if cut and not cut.objects:
    bpy.data.collections.remove(cut)
bpy.ops.wm.save_as_mainfile(filepath=f"{ROOT}/blender/OW2000.blend")

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons)
        for o in parts}
result = {"tris": tris, "total": sum(tris.values()),
          "files": sorted(os.listdir(TEX)) + os.listdir(EXP)}
