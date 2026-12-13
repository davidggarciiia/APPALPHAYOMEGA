# Press banca con el muñeco de David: 6 planos (19,5 s a 24 fps) + puntos de anclaje para las flechas.
# Uso:  blender --background --python press_banca.py                 (render completo -> frames_press/ y anclas.json)
#       MODO=prueba blender --background --python press_banca.py     (1 fotograma por plano -> prueba/)
#       MODO=diag   blender --background --python press_banca.py     (busca la causa de los fotogramas oscuros)
import bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import crear_muneco as M

scn, col, AQUI, arm = M.scn, M.col, M.AQUI, M.arm
MODO = os.environ.get("MODO", "")
ACERO = M.mat("acero", (0.55, 0.56, 0.58), 0.3)
ORO = M.mat("oro", (0.83, 0.60, 0.12), 0.35)
for m in (ACERO, ORO):
    m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0
DISCO = M.mat("disco", (0.02, 0.02, 0.02), 0.6)
TAPIZ = M.mat("tapiz", (0.03, 0.03, 0.035), 0.45)

ALTO_BANCO = 0.45
Z_CUERPO = ALTO_BANCO + 0.125  # eje del tronco tumbado


def caja(nombre, centro, tam, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centro)
    o = bpy.context.object
    o.name, o.scale = nombre, tam
    o.data.materials.append(material)
    return o


caja("banco", (0, 0.40, ALTO_BANCO - 0.04), (0.30, 1.25, 0.08), TAPIZ)
for y in (-0.10, 0.90):
    caja("pata", (0, y, (ALTO_BANCO - 0.08) / 2), (0.06, 0.06, ALTO_BANCO - 0.08), ACERO)
    caja("base", (0, y, 0.015), (0.50, 0.07, 0.03), ACERO)

barra = bpy.data.objects.new("barra", None)
col.objects.link(barra)


def cilindro(radio, largo, x, material):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radio, depth=largo, location=(x, 0, 0),
                                        rotation=(0, math.radians(90), 0))
    o = bpy.context.object
    o.data.materials.append(material)
    o.data.polygons.foreach_set("use_smooth", [p.area < 0.01 for p in o.data.polygons])
    o.parent = barra


cilindro(0.014, 1.70, 0, ACERO)
for x in (0.66, -0.66):
    cilindro(0.21, 0.035, x, DISCO)
    cilindro(0.15, 0.03, x + math.copysign(0.035, x), DISCO)
    cilindro(0.03, 0.05, x - math.copysign(0.045, x), ORO)

# ---------- pose ----------
TUMBADO = Matrix.Rotation(math.radians(-90), 3, "X")  # boca arriba, cabeza hacia +Y
L_BRAZO, L_ANTE = 0.28, 0.31  # el antebrazo incluye media mano (agarre)
AGARRE = 0.33
ARRIBA = Vector((0, 0.44, Z_CUERPO + 0.555))
ABAJO = Vector((0, 0.37, Z_CUERPO + 0.17))


def hacia(direccion):
    return Vector((0, 0, -1)).rotation_difference(direccion.normalized()).to_matrix()


def press(frame, s):
    """s = 0 brazos extendidos … 1 barra en el pecho."""
    pb = ARRIBA.lerp(ABAJO, s)
    barra.location = pb
    barra.keyframe_insert("location", frame=frame)
    g = {"raiz": TUMBADO}
    for l, x in (("L", 1), ("R", -1)):
        giro = Matrix.Rotation(math.radians(16 * x), 3, "Z")
        g[f"muslo.{l}"] = giro @ M.Rx(-79)
        g[f"tibia.{l}"] = giro @ M.Rx(10)
        g[f"pie.{l}"] = giro
        hombro = Vector((x * 0.215, 0.48, Z_CUERPO))
        mano = Vector((x * AGARRE, pb.y, pb.z))
        v = mano - hombro
        d = min(v.length, L_BRAZO + L_ANTE - 0.004)
        a = (L_BRAZO ** 2 - L_ANTE ** 2 + d ** 2) / (2 * d)
        h = math.sqrt(max(L_BRAZO ** 2 - a ** 2, 0))
        u = v.normalized()
        polo = Vector((x * 1.0, -0.75, -0.45))  # codos hacia fuera y hacia los pies (~45° del tronco)
        polo = (polo - polo.dot(u) * u).normalized()
        codo = hombro + u * a + polo * h
        g[f"brazo.{l}"] = hacia(codo - hombro)
        g[f"antebrazo.{l}"] = hacia(mano - codo)
    M.posar(frame, g, (0, -0.93, Z_CUERPO))


def suave(t):
    return 0.5 - 0.5 * math.cos(math.pi * max(0.0, min(1.0, t)))


REP = 72  # 3 s: baja 1,25 s · pausa 0,25 s · sube 1 s · bloqueo 0,5 s


def fase(i):
    i %= REP
    return suave(i / 30) if i < 36 else 1 - suave((i - 36) / 24)


# ---------- planos: (nombre, frames, cámara inicio, cámara fin, objetivo, focal, desfase de la repetición) ----------
PLANOS = [
    ("intro", 60, (2.3, -2.6, 1.8), (1.9, -2.2, 1.6), (0, 0.20, 0.70), 35, 60),
    ("colocacion", 84, (2.8, -1.3, 1.5), (2.6, -1.2, 1.45), (0, 0.05, 0.60), 35, None),  # barra bloqueada arriba
    ("agarre", 84, (0.0, -0.9, 3.9), (0.0, -0.7, 3.6), (0, 0.30, 0.60), 35, 60),
    ("bajada", 84, (-1.7, 2.5, 2.5), (-1.5, 2.3, 2.3), (0, 0.25, 0.75), 35, 0),
    ("empuje", 84, (-2.7, -1.7, 1.25), (-2.5, -1.6, 1.2), (0, 0.20, 0.80), 35, 36),
    ("cierre", 72, (-1.9, -2.2, 1.6), (-2.3, -2.6, 1.8), (0, 0.20, 0.70), 35, 60),
]
TOTAL = sum(p[1] for p in PLANOS)

# cada plano arranca en el punto de la repetición que mejor enseña su consejo
f = 1
for _, n, *_resto, desfase in PLANOS:
    for i in range(n):
        press(f, 0.0 if desfase is None else fase(i + desfase))
        f += 1

scn.render.fps = 24
scn.render.resolution_x, scn.render.resolution_y = 720, 1280
scn.frame_start, scn.frame_end = 1, TOTAL
try:
    scn.eevee.taa_render_samples = 32
except Exception:
    pass
M.LUCES[1].data.energy = 170
for o in M.LUCES:
    M.apuntar(o, tuple(o.location), (0, 0.25, 0.62))

# huesos cuya cabeza (o cola) sirve de ancla para las flechas
ANCLAS = {
    "hombro": ("brazo.L", "head"), "hombroR": ("brazo.R", "head"),
    "codo": ("antebrazo.L", "head"), "codoR": ("antebrazo.R", "head"),
    "mano": ("mano.L", "tail"), "manoR": ("mano.R", "tail"),
    "rodilla": ("tibia.L", "head"), "pie": ("pie.L", "tail"), "pieR": ("pie.R", "tail"),
    "cadera": ("cadera", "head"), "pecho": ("pecho", "head"), "cabeza": ("cabeza", "tail"),
}


def brillo(ruta):
    img = bpy.data.images.load(ruta)
    px = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return float(px.reshape(-1, 4)[::7, :3].mean())


def colocar(frame):
    """Pone el fotograma global y su cámara; devuelve (nombre del plano, índice dentro del plano)."""
    ini = 1
    for nombre, n, c0, c1, obj, focal, _ in PLANOS:
        if frame < ini + n:
            t = (frame - ini) / max(n - 1, 1)
            M.cam.data.lens = focal
            M.apuntar(M.cam, tuple(Vector(c0).lerp(Vector(c1), suave(t))), obj)
            scn.frame_set(frame)
            bpy.context.view_layer.update()
            return nombre, frame - ini
        ini += n


def render(ruta, referencia=None, intentos=8):
    """Renderiza y repite si el fotograma sale oscuro (fallo intermitente de EEVEE en segundo plano)."""
    scn.render.filepath = ruta
    for k in range(intentos):
        bpy.ops.render.render(write_still=True)
        b = brillo(ruta)
        if referencia is None or b > 0.7 * referencia:
            return b, k
    return b, intentos


def proyectar(p):
    v = world_to_camera_view(scn, M.cam, Vector(p))
    return [round(v.x * 1080, 1), round((1 - v.y) * 1920, 1)]


if MODO == "diag":
    scn.render.resolution_percentage = 25
    for o in M.LUCES:
        o.data.use_shadow = False
    clave = M.LUCES[0].data
    for etiqueta, tipo, energia in (("area", "AREA", 300), ("foco", "SPOT", 900), ("sol", "SUN", 3.0), ("punto", "POINT", 900)):
        clave.type = tipo
        clave = M.LUCES[0].data
        clave.energy, clave.use_shadow = energia, True
        colocar(1)
        vals = [round(render(os.path.join(AQUI, "prueba", "diag_" + etiqueta + ".png"))[0], 3) for _ in range(14)]
        print("DIAG", etiqueta, vals)
elif MODO == "prueba":
    ini = 1
    for nombre, n, *_ in PLANOS:
        colocar(ini + n // 2)
        ref = render(os.path.join(AQUI, "prueba", f"{nombre}.png"))[0]
        print("PRUEBA", nombre, render(os.path.join(AQUI, "prueba", f"{nombre}.png"), ref))
        ini += n
else:
    if MODO != "anclas":
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(AQUI, "press_banca.blend"))
    anclas = {k: [] for k in list(ANCLAS) + ["barra", "barraL", "barraR"]}
    planos, ref, plano_actual, repetidos = [], None, None, 0
    ini = 1
    for nombre, n, *_ in PLANOS:
        planos.append({"nombre": nombre, "inicio": ini - 1, "frames": n})
        ini += n
    for fr in range(1, TOTAL + 1):
        nombre, _ = colocar(fr)
        ruta = os.path.join(AQUI, "frames_press", f"f_{fr:04d}.png")
        if nombre != plano_actual:  # brillo de referencia del plano: el mejor de 4 intentos
            plano_actual = nombre
            ref = 0.0 if MODO == "anclas" or os.path.exists(ruta) else render(ruta)[0]
        b, k = (ref, 0) if MODO == "anclas" or os.path.exists(ruta) else render(ruta, ref)
        repetidos += k
        ref = max(ref, b)
        for clave, (hueso, extremo) in ANCLAS.items():
            anclas[clave].append(proyectar(getattr(arm.pose.bones[hueso], extremo)))
        anclas["barra"].append(proyectar(barra.location))
        anclas["barraL"].append(proyectar(barra.location + Vector((AGARRE, 0, 0))))
        anclas["barraR"].append(proyectar(barra.location - Vector((AGARRE, 0, 0))))
    with open(os.path.join(AQUI, "anclas.json"), "w", encoding="utf-8") as fh:
        json.dump({"fps": 24, "total": TOTAL, "planos": planos, "anclas": anclas}, fh)
    print("HECHO", TOTAL, "fotogramas;", repetidos, "repetidos por salir oscuros")
