# Muñeco 3D articulado de David (entrenador) para vídeos de ejercicios.
# Uso:  blender --background --python crear_muneco.py
# Genera: david.blend, david.glb, vistas/*.png y frames/sentadilla_####.png
import bpy, bmesh, math, os
from mathutils import Matrix, Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
col = scn.collection


# ---------- materiales ----------
def mat(nombre, rgb, rough=0.6):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    return m


PIEL = mat("piel", (0.80, 0.56, 0.44))
BLANCO = mat("camiseta", (0.92, 0.92, 0.90), 0.8)
NEGRO = mat("pantalon", (0.02, 0.02, 0.025), 0.7)
GORRA = mat("gorra", (0.23, 0.24, 0.26), 0.85)
BARBA = mat("barba", (0.30, 0.15, 0.07), 0.9)
OJO = mat("ojo", (0.02, 0.02, 0.02), 0.3)
LOGO = mat("logo", (0.05, 0.05, 0.05), 0.6)
SUELO = mat("suelo", (0.05, 0.05, 0.055), 0.95)
TATU = mat("tatuaje", (0.33, 0.27, 0.25), 0.7)


# ---------- armadura ----------
#            nombre: (cabeza, cola, padre)
H = {
    "raiz": ((0, 0, 0), (0, 0, 0.1), None),
    "cadera": ((0, 0, 0.93), (0, 0, 1.05), "raiz"),
    "columna": ((0, 0, 1.05), (0, 0, 1.24), "cadera"),
    "pecho": ((0, 0, 1.24), (0, 0, 1.45), "columna"),
    "cuello": ((0, 0, 1.45), (0, 0, 1.54), "pecho"),
    "cabeza": ((0, 0, 1.54), (0, 0, 1.79), "cuello"),
}
for s, x in (("L", 1), ("R", -1)):
    H[f"brazo.{s}"] = ((x * 0.215, 0, 1.41), (x * 0.215, 0, 1.13), "pecho")
    H[f"antebrazo.{s}"] = ((x * 0.215, 0, 1.13), (x * 0.215, 0, 0.87), f"brazo.{s}")
    H[f"mano.{s}"] = ((x * 0.215, 0, 0.87), (x * 0.215, 0, 0.77), f"antebrazo.{s}")
    H[f"muslo.{s}"] = ((x * 0.10, 0, 0.93), (x * 0.10, 0, 0.50), "cadera")
    H[f"tibia.{s}"] = ((x * 0.10, 0, 0.50), (x * 0.10, 0, 0.09), f"muslo.{s}")
    H[f"pie.{s}"] = ((x * 0.10, 0, 0.09), (x * 0.10, -0.16, 0.02), f"tibia.{s}")
L_MUSLO, L_TIBIA = 0.43, 0.41

arm_data = bpy.data.armatures.new("DavidRig")
arm = bpy.data.objects.new("David", arm_data)
col.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for n, (h, t, p) in H.items():
    eb = arm_data.edit_bones.new(n)
    eb.head, eb.tail = h, t
    if p:
        eb.parent = arm_data.edit_bones[p]
bpy.ops.object.mode_set(mode="OBJECT")
arm_data.display_type = "STICK"


# ---------- piezas ----------
def terminar(obj, hueso, material, escala=(1, 1, 1)):
    obj.scale = escala
    obj.data.materials.append(material)
    if obj.type == "MESH":
        obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))
    bpy.context.view_layer.update()
    b = arm_data.bones[hueso]
    pm = arm.matrix_world @ b.matrix_local @ Matrix.Translation((0, b.length, 0))
    obj.parent, obj.parent_type, obj.parent_bone = arm, "BONE", hueso
    obj.matrix_parent_inverse = pm.inverted()
    return obj


def esfera(hueso, material, pos, r, escala=(1, 1, 1), media=False):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=pos, segments=32, ring_count=16)
    o = bpy.context.object
    if media:  # solo la mitad superior (gorra)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context="VERTS")
        bm.to_mesh(o.data)
        bm.free()
    return terminar(o, hueso, material, escala)


def cono(hueso, material, x, z0, z1, r0, r1, escala=(1, 1, 1), y=0):
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=r0, radius2=r1, depth=abs(z1 - z0),
                                    location=(x, y, (z0 + z1) / 2))
    return terminar(bpy.context.object, hueso, material, escala)


# tronco
esfera("cadera", NEGRO, (0, 0, 0.97), 1, (0.175, 0.125, 0.115))
cono("columna", BLANCO, 0, 0.98, 1.24, 0.155, 0.175, (1, 0.72, 1))
esfera("pecho", BLANCO, (0, 0, 1.24), 1, (0.175, 0.126, 0.07))
cono("pecho", BLANCO, 0, 1.24, 1.42, 0.175, 0.205, (1, 0.72, 1))
esfera("pecho", BLANCO, (0, 0, 1.42), 1, (0.205, 0.147, 0.07))
# cuello y cabeza
cono("cuello", PIEL, 0, 1.43, 1.57, 0.058, 0.055)
esfera("cabeza", PIEL, (0, 0, 1.66), 0.115, (1, 1.05, 1.15))
esfera("cabeza", BARBA, (0, -0.02, 1.585), 0.11, (1, 1, 0.64))
esfera("cabeza", PIEL, (0, -0.122, 1.655), 0.016)  # nariz
for x in (0.04, -0.04):
    esfera("cabeza", OJO, (x, -0.108, 1.682), 0.012)
    esfera("cabeza", PIEL, (x * 2.95, 0, 1.665), 0.022, (0.5, 1, 1.3))  # orejas
esfera("cabeza", GORRA, (0, 0, 1.705), 0.124, (1, 1.05, 0.78), media=True)
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.085, depth=0.012, location=(0, -0.155, 1.708),
                                    rotation=(math.radians(-8), 0, 0))
terminar(bpy.context.object, "cabeza", GORRA, (1, 1.15, 1))
# logo del pecho
pecho_malla = next(o for o in col.objects if o.type == "MESH" and o.parent_bone == "pecho" and o.dimensions.z > 0.15)
try:
    FUENTE = bpy.data.fonts.load(r"C:\Windows\Fonts\georgiab.ttf")
except Exception:
    FUENTE = None
for txt, z, tam, espaciado in (("ALPHA \u03a9 OMEGA", 1.34, 0.031, 1.0), ("TRAINING", 1.30, 0.016, 1.7)):
    cu = bpy.data.curves.new(txt, "FONT")
    cu.body, cu.size, cu.align_x, cu.space_character = txt, tam, "CENTER", espaciado
    if FUENTE:
        cu.font = FUENTE
    tmp = bpy.data.objects.new("tmp", cu)
    col.objects.link(tmp)
    bpy.context.view_layer.update()
    malla = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    t = bpy.data.objects.new("logo " + txt, malla)
    col.objects.link(t)
    t.location, t.rotation_euler = (0, -0.25, z), (math.radians(90), 0, 0)
    sw = t.modifiers.new("pegar", "SHRINKWRAP")  # proyecta las letras sobre la curva del pecho
    sw.target, sw.wrap_method, sw.offset = pecho_malla, "PROJECT", 0.0015
    sw.use_project_x, sw.use_project_y, sw.use_project_z = False, False, True
    sw.use_negative_direction, sw.use_positive_direction = True, False
    terminar(t, "pecho", LOGO)
# brazos y piernas
for s, x in (("L", 1), ("R", -1)):
    X = x * 0.215
    esfera(f"brazo.{s}", BLANCO, (X, 0, 1.41), 0.078)
    cono(f"brazo.{s}", BLANCO, X, 1.41, 1.27, 0.076, 0.068)
    cono(f"brazo.{s}", PIEL, X, 1.29, 1.13, 0.062, 0.052)
    esfera(f"antebrazo.{s}", PIEL, (X, 0, 1.13), 0.052)
    cono(f"antebrazo.{s}", TATU if s == "L" else PIEL, X, 1.13, 0.87, 0.052, 0.036)
    esfera(f"mano.{s}", PIEL, (X, 0, 0.82), 1, (0.036, 0.046, 0.062))
    X = x * 0.10
    esfera(f"muslo.{s}", NEGRO, (X, 0, 0.93), 0.092)
    cono(f"muslo.{s}", NEGRO, X, 0.93, 0.66, 0.092, 0.084)
    cono(f"muslo.{s}", PIEL, X, 0.68, 0.50, 0.074, 0.062)
    esfera(f"tibia.{s}", PIEL, (X, 0, 0.50), 0.062)
    cono(f"tibia.{s}", PIEL, X, 0.50, 0.09, 0.062, 0.042)
    esfera(f"pie.{s}", PIEL, (X, 0, 0.085), 0.044)
    esfera(f"pie.{s}", PIEL, (X, -0.07, 0.04), 1, (0.05, 0.125, 0.04))


# ---------- poses: rotación absoluta (espacio armadura) por hueso ----------
def Rx(grados):
    return Matrix.Rotation(math.radians(grados), 3, "X")


def posar(frame, giros, cadera=(0, 0, 0)):
    """giros: {hueso: matriz 3x3 absoluta}. Lo no indicado sigue a su padre."""
    D = {}
    for n, (_, _, p) in H.items():  # H está en orden padre -> hijo
        Dp = D[p] if p else Matrix.Identity(3)
        D[n] = giros.get(n, Dp)
        pb = arm.pose.bones[n]
        rest = arm_data.bones[n].matrix_local.to_3x3()
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (rest.inverted() @ Dp.inverted() @ D[n] @ rest).to_quaternion()
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if n == "cadera":
            pb.location = rest.inverted() @ Dp.inverted() @ Vector(cadera)
            pb.keyframe_insert("location", frame=frame)


def sentadilla(frame, s):
    """s = 0 de pie … 1 abajo. Pies clavados al suelo."""
    a1, a2, torso = 88 * s, 32 * s, 42 * s
    r1, r2 = math.radians(a1), math.radians(a2)
    dz = L_TIBIA * math.cos(r2) + L_MUSLO * math.cos(r1) - (L_TIBIA + L_MUSLO)
    dy = L_MUSLO * math.sin(r1) - L_TIBIA * math.sin(r2)
    g = {"columna": Rx(torso * 0.6), "pecho": Rx(torso), "cuello": Rx(torso * 0.5), "cabeza": Rx(torso * 0.2)}
    for l in ("L", "R"):
        g[f"muslo.{l}"] = Rx(-a1)
        g[f"tibia.{l}"] = Rx(a2)
        g[f"pie.{l}"] = Matrix.Identity(3)
        g[f"brazo.{l}"] = Rx(-75 * s)
        g[f"antebrazo.{l}"] = Rx(-88 * s)
    posar(frame, g, (0, dy, dz))


if __name__ == "__main__":
    N = 60
    for f in range(1, N + 1):
        sentadilla(f, 0.5 - 0.5 * math.cos(2 * math.pi * (f - 1) / N))
    scn.frame_start, scn.frame_end = 1, N
    scn.render.fps = 30

# ---------- escena ----------
bpy.ops.mesh.primitive_plane_add(size=30)
bpy.context.object.data.materials.append(SUELO)
w = bpy.data.worlds.new("mundo")
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.012, 0.014, 1)
scn.world = w


def luz(tipo, pos, energia, tam=None, color=(1, 1, 1)):
    d = bpy.data.lights.new(tipo, tipo)
    d.energy, d.color = energia, color
    d.use_shadow = False  # las sombras de EEVEE fallan al azar en segundo plano (fotogramas oscuros)
    if tam:
        d.size = tam
    o = bpy.data.objects.new(tipo, d)
    o.location = pos
    col.objects.link(o)
    return o


diana = bpy.data.objects.new("diana", None)
diana.location = (0, 0.1, 0.92)
col.objects.link(diana)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.lens = 50
col.objects.link(cam)
scn.camera = cam
def apuntar(obj, pos, objetivo=None):
    """Coloca y orienta sin restricciones (las TRACK_TO fallaban en algunos fotogramas en segundo plano)."""
    obj.location = pos
    destino = Vector(objetivo if objetivo else diana.location)
    obj.rotation_euler = (destino - Vector(pos)).to_track_quat("-Z", "Y").to_euler()


LUCES = [luz("AREA", (2.5, -3, 3.5), 300, 3), luz("AREA", (-3, -1.5, 2), 90, 4),
         luz("AREA", (0, 3.5, 2.5), 120, 2, (1.0, 0.78, 0.35))]
for o in LUCES:
    apuntar(o, tuple(o.location))
apuntar(cam, (0, -3.9, 1.25))

for motor in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scn.render.engine = motor
        break
    except TypeError:
        pass
try:
    scn.view_settings.view_transform = "Standard"
except TypeError:
    pass
scn.render.resolution_x, scn.render.resolution_y = 720, 900
scn.render.image_settings.file_format = "PNG"

if __name__ == "__main__":
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, "david.blend"))
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(AQUI, "david.glb"), export_format="GLB", export_apply=True)
    except Exception as e:
        print("GLB no exportado:", e)

    # vistas de pie (frame 1) desde 4 ángulos
    scn.frame_set(1)
    for nombre, ang in (("frente", 0), ("tres-cuartos", 40), ("perfil", 90), ("espalda", 180)):
        a = math.radians(ang)
        apuntar(cam, (3.9 * math.sin(a), -3.9 * math.cos(a), 1.25))
        scn.render.filepath = os.path.join(AQUI, "vistas", nombre + ".png")
        bpy.ops.render.render(write_still=True)

    # animación de la sentadilla en tres cuartos
    a = math.radians(50)
    apuntar(cam, (3.9 * math.sin(a), -3.9 * math.cos(a), 1.25))
    scn.render.filepath = os.path.join(AQUI, "frames", "sentadilla_")
    bpy.ops.render.render(animation=True)
