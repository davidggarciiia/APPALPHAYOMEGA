# Librería común para los tutoriales de ejercicios con el muñeco de David.
# Un ejercicio = ejercicios/<slug>.py (poses, material y planos) + ejercicios/<slug>.json (textos y flechas).
# Lee ejercicios/press_banca.py como ejemplo completo y GUIA.md para el flujo de trabajo.
#
# Ejes: Z arriba, el muñeco de pie mira hacia -Y, su izquierda (L) es +X. Unidades en metros.
import bpy, json, math, os, shutil, sys
import numpy as np
from mathutils import Matrix, Vector
from bpy_extras.object_utils import world_to_camera_view

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import crear_muneco as M

scn, col, arm = M.scn, M.col, M.arm
Rx = M.Rx
I3 = Matrix.Identity(3)


def Ry(grados):
    return Matrix.Rotation(math.radians(grados), 3, "Y")


def Rz(grados):
    return Matrix.Rotation(math.radians(grados), 3, "Z")


# Rx(+a): el tronco se inclina hacia delante (-Y); un hueso que cuelga (brazo, muslo) se va hacia atrás (+Y).
# Rx(-a): el brazo o el muslo suben hacia delante. Ry(+a) en brazo.L lo abre hacia fuera... compruébalo siempre en MODO=prueba.

L_BRAZO, L_ANTE = 0.28, 0.31  # hombro→codo, codo→centro del agarre (media mano incluida)
L_MUSLO, L_TIBIA = 0.43, 0.41
TOBILLO = 0.09  # altura del tobillo con el pie plano en el suelo
REPOSO = {n: Vector(h) for n, (h, _, _) in M.H.items()}  # cabeza de cada hueso, de pie

MAT = {
    "acero": M.mat("acero", (0.55, 0.56, 0.58), 0.3),
    "oro": M.mat("oro", (0.83, 0.60, 0.12), 0.35),
    "negro": M.mat("disco", (0.02, 0.02, 0.02), 0.6),
    "tapiz": M.mat("tapiz", (0.03, 0.03, 0.035), 0.45),
    "goma": M.mat("goma", (0.10, 0.10, 0.11), 0.9),
}
for _n in ("acero", "oro"):
    MAT[_n].node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0


def suave(t):
    """0→1 con entrada y salida suaves; t se recorta a [0, 1]."""
    return 0.5 - 0.5 * math.cos(math.pi * max(0.0, min(1.0, t)))


def repeticion(i, total=72, ida=30, pausa=6, vuelta=24):
    """Fase 0→1→0 de una repetición en bucle de `total` fotogramas (24 fps): ida, pausa en 1, vuelta, pausa en 0."""
    i %= total
    if i < ida:
        return suave(i / ida)
    if i < ida + pausa:
        return 1.0
    return 1 - suave((i - ida - pausa) / vuelta)


def hacia(direccion):
    """Giro absoluto que apunta un hueso (que en reposo cuelga hacia -Z) en `direccion`."""
    return Vector((0, 0, -1)).rotation_difference(Vector(direccion).normalized()).to_matrix()


# ---------- pose ----------
class Pose:
    """Pose del muñeco en un fotograma. Giros ABSOLUTOS por hueso; lo no indicado sigue a su padre.

    Huesos: raiz, cadera, columna, pecho, cuello, cabeza, brazo.L/R, antebrazo.L/R, mano.L/R,
    muslo.L/R, tibia.L/R, pie.L/R.
    Orden recomendado: 1) raiz/cadera y tronco  2) piernas  3) brazos (dependen del tronco).
    """

    def __init__(self):
        self.g = {}
        self.cadera = Vector((0, 0, 0))  # desplazamiento de la cadera respecto a la posición de pie

    def giro(self, hueso, matriz):
        self.g[hueso] = matriz
        return self

    def _fk(self):
        pos, D = {}, {}
        for n, (_, _, p) in M.H.items():
            Dp = D[p] if p else I3
            D[n] = self.g.get(n, Dp)
            if not p:
                pos[n] = Vector((0, 0, 0))
            else:
                pos[n] = pos[p] + Dp @ (REPOSO[n] - REPOSO[p])
                if n == "cadera":
                    pos[n] = pos[n] + self.cadera
        return pos, D

    def punto(self, hueso):
        """Posición en el mundo de la cabeza del hueso: brazo.L = hombro, antebrazo.L = codo, mano.L = muñeca,
        muslo.L = articulación de la cadera, tibia.L = rodilla, pie.L = tobillo."""
        return self._fk()[0][hueso].copy()

    def _ik(self, origen, destino, l1, l2, polo):
        v = Vector(destino) - origen
        d = max(min(v.length, l1 + l2 - 0.004), abs(l1 - l2) + 0.004)
        a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
        h = math.sqrt(max(l1 * l1 - a * a, 0))
        u = v.normalized()
        polo = Vector(polo)
        polo = polo - polo.dot(u) * u
        polo = polo.normalized() if polo.length > 1e-6 else Vector((0, -1, 0))
        medio = origen + u * a + polo * h
        return medio, origen + u * d

    def mano(self, lado, punto, polo=None):
        """Lleva el agarre de la mano (L o R) a `punto` del mundo. `polo`: hacia dónde apunta el codo
        (por defecto, abajo y hacia fuera). Devuelve la posición real alcanzada."""
        x = 1 if lado == "L" else -1
        hombro = self.punto(f"brazo.{lado}")
        codo, fin = self._ik(hombro, punto, L_BRAZO, L_ANTE, polo or (x * 0.6, 0.3, -1))
        self.g[f"brazo.{lado}"] = hacia(codo - hombro)
        self.g[f"antebrazo.{lado}"] = hacia(fin - codo)
        self.g.pop(f"mano.{lado}", None)
        return fin

    def pie(self, lado, tobillo, polo=(0, -1, 0.2), giro_pie=None):
        """Lleva el tobillo (L o R) a `tobillo` del mundo; la rodilla apunta hacia `polo`.
        El pie queda plano mirando a -Y salvo que pases `giro_pie` (matriz absoluta)."""
        x = 1 if lado == "L" else -1
        cad = self.punto(f"muslo.{lado}")
        rodilla, fin = self._ik(cad, tobillo, L_MUSLO, L_TIBIA, polo)
        self.g[f"muslo.{lado}"] = hacia(rodilla - cad)
        self.g[f"tibia.{lado}"] = hacia(fin - rodilla)
        self.g[f"pie.{lado}"] = giro_pie if giro_pie is not None else I3
        return fin

    def pies_en_suelo(self, separacion=0.10, y=0.0, abrir=8, polo=None):
        """Los dos pies planos en el suelo. `separacion`: X de cada tobillo; `abrir`: grados de puntas hacia fuera."""
        for lado, x in (("L", 1), ("R", -1)):
            self.pie(lado, (x * separacion, y, TOBILLO), polo or (x * math.sin(math.radians(abrir)) * 1.0, -1, 0.2), Rz(x * abrir))
        return self

    def aplicar(self, frame):
        M.posar(frame, self.g, tuple(self.cadera))


# ---------- material ----------
def _malla(obj, material, suavizar=True):
    obj.data.materials.append(material)
    if suavizar:
        obj.data.polygons.foreach_set("use_smooth", [p.area < 0.02 for p in obj.data.polygons])
    return obj


def caja(nombre, centro, tam, material="tapiz"):
    bpy.ops.mesh.primitive_cube_add(size=1, location=centro)
    o = bpy.context.object
    o.name, o.scale = nombre, tam
    return _malla(o, MAT[material], False)


def cilindro(radio, largo, centro=(0, 0, 0), eje="X", material="acero", padre=None):
    rot = {"X": (0, math.radians(90), 0), "Y": (math.radians(90), 0, 0), "Z": (0, 0, 0)}[eje]
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radio, depth=largo, location=centro, rotation=rot)
    o = _malla(bpy.context.object, MAT[material])
    if padre:
        o.parent = padre
    return o


def banco(y_centro=0.40, largo=1.25, alto=0.45, ancho=0.30):
    """Banco plano a lo largo de Y. La superficie queda a `alto`."""
    caja("banco", (0, y_centro, alto - 0.04), (ancho, largo, 0.08), "tapiz")
    for y in (y_centro - largo / 2 + 0.12, y_centro + largo / 2 - 0.12):
        caja("pata", (0, y, (alto - 0.08) / 2), (0.06, 0.06, alto - 0.08), "acero")
        caja("base", (0, y, 0.015), (0.50, 0.07, 0.03), "acero")


def barra(largo=1.70, discos=True):
    """Barra olímpica a lo largo de X. Devuelve un objeto vacío: muévelo con `mover`."""
    o = bpy.data.objects.new("barra", None)
    col.objects.link(o)
    cilindro(0.014, largo, padre=o)
    if discos:
        for x in (largo / 2 - 0.19, -(largo / 2 - 0.19)):
            s = math.copysign(1, x)
            cilindro(0.21, 0.035, (x, 0, 0), material="negro", padre=o)
            cilindro(0.15, 0.03, (x + s * 0.035, 0, 0), material="negro", padre=o)
            cilindro(0.03, 0.05, (x - s * 0.045, 0, 0), material="oro", padre=o)
    return o


def mancuerna():
    """Mancuerna con el mango a lo largo de X (centro = agarre). Devuelve un vacío: muévelo con `mover`."""
    o = bpy.data.objects.new("mancuerna", None)
    col.objects.link(o)
    cilindro(0.014, 0.30, padre=o)
    for x in (0.11, -0.11):
        cilindro(0.065, 0.07, (x, 0, 0), material="negro", padre=o)
        cilindro(0.02, 0.012, (math.copysign(0.07, x), 0, 0), material="oro", padre=o)
    return o


def esterilla(y_centro=0.0, largo=1.9, ancho=0.65):
    return caja("esterilla", (0, y_centro, 0.006), (ancho, largo, 0.012), "goma")


def mover(obj, frame, pos, giro=None):
    """Coloca un objeto (barra, mancuerna…) en un fotograma. `giro`: matriz 3x3 absoluta opcional."""
    obj.location = pos
    obj.keyframe_insert("location", frame=frame)
    if giro is not None:
        obj.rotation_euler = giro.to_euler()
        obj.keyframe_insert("rotation_euler", frame=frame)


# ---------- planos, render y anclas ----------
ANCHO, ALTO = 1920, 1080  # coordenadas de las anclas (el 3D se renderiza a 1280x720 y Remotion lo amplía)
ARTICULACIONES = {
    "cabeza": ("cabeza", "tail"), "cuello": ("cuello", "head"), "pecho": ("pecho", "head"), "cadera": ("cadera", "head"),
    "hombro.L": ("brazo.L", "head"), "hombro.R": ("brazo.R", "head"),
    "codo.L": ("antebrazo.L", "head"), "codo.R": ("antebrazo.R", "head"),
    "mano.L": ("mano.L", "tail"), "mano.R": ("mano.R", "tail"),
    "rodilla.L": ("tibia.L", "head"), "rodilla.R": ("tibia.R", "head"),
    "tobillo.L": ("pie.L", "head"), "tobillo.R": ("pie.R", "head"),
    "pie.L": ("pie.L", "tail"), "pie.R": ("pie.R", "tail"),
}


def plano(nombre, frames, cam0, cam1, objetivo, focal=35, desfase=0):
    """Un plano de cámara: va de cam0 a cam1 mirando a `objetivo`. `desfase` lo recibe tu función de pose."""
    return dict(nombre=nombre, frames=frames, cam0=cam0, cam1=cam1, objetivo=objetivo, focal=focal, desfase=desfase)


def _proyectar(p):
    v = world_to_camera_view(scn, M.cam, Vector(p))
    return [round(v.x * ANCHO, 1), round((1 - v.y) * ALTO, 1)]


def ejecutar(slug, planos, fotograma, anclas_extra=None, centro_luz=(0, 0, 0.9)):
    """Anima y renderiza el tutorial.

    fotograma(f, plano, i): función tuya; coloca la pose (Pose().aplicar(f)) y el material (mover) del
        fotograma global f (1…total); `i` es el índice dentro del plano y plano["desfase"] su desfase.
    anclas_extra: {nombre: objeto de Blender o función(f) -> punto del mundo} para flechas a barra, mancuernas…

    Variable de entorno MODO:
      prueba  → 1 fotograma por plano (el central) + anclas. Rápido: úsalo para iterar.
      anclas  → solo recalcula anclas.json, sin renderizar.
      (vacío) → render completo; reanuda si se corta. LIMPIO=1 borra antes los fotogramas existentes.
    FRAMES="12,80" renderiza solo esos fotogramas globales (además del modo prueba).
    """
    modo = os.environ.get("MODO", "")
    salida = os.path.join(AQUI, "salida", slug)
    dir_frames = os.path.join(salida, "public", "frames", slug)
    os.makedirs(os.path.join(salida, "prueba"), exist_ok=True)
    total = sum(p["frames"] for p in planos)

    indice, ini = [], 1
    for p in planos:
        for i in range(p["frames"]):
            fotograma(ini + i, p, i)
            indice.append((p, i))
        ini += p["frames"]

    scn.render.fps = 24
    scn.render.resolution_x, scn.render.resolution_y = 1280, 720
    scn.frame_start, scn.frame_end = 1, total
    try:
        scn.eevee.taa_render_samples = 32
    except Exception:
        pass
    M.LUCES[1].data.energy = 170
    for o in M.LUCES:
        M.apuntar(o, tuple(o.location), centro_luz)

    def colocar(f):
        p, i = indice[f - 1]
        t = i / max(p["frames"] - 1, 1)
        M.cam.data.lens = p["focal"]
        M.apuntar(M.cam, tuple(Vector(p["cam0"]).lerp(Vector(p["cam1"]), suave(t))), p["objetivo"])
        scn.frame_set(f)
        bpy.context.view_layer.update()
        return p

    def ruta(f):
        return os.path.join(dir_frames, f"f_{f:04d}.png")

    def render(f):
        scn.render.filepath = ruta(f)
        bpy.ops.render.render(write_still=True)

    extra = anclas_extra or {}
    anclas = {k: [] for k in list(ARTICULACIONES) + list(extra)}
    pedidos = [int(x) for x in os.environ.get("FRAMES", "").split(",") if x.strip()]
    centrales, ini = {}, 1
    for p in planos:
        centrales[ini + p["frames"] // 2] = p["nombre"]
        ini += p["frames"]
    if modo == "" and os.environ.get("LIMPIO"):
        shutil.rmtree(dir_frames, ignore_errors=True)

    for f in range(1, total + 1):
        colocar(f)
        for clave, (hueso, extremo) in ARTICULACIONES.items():
            anclas[clave].append(_proyectar(getattr(arm.pose.bones[hueso], extremo)))
        for clave, fuente in extra.items():
            anclas[clave].append(_proyectar(fuente(f) if callable(fuente) else fuente.matrix_world.translation))
        if modo == "anclas":
            continue
        if modo == "prueba":
            if f in centrales or f in pedidos:
                render(f)
                shutil.copy(ruta(f), os.path.join(salida, "prueba", f"{centrales.get(f, 'f')}_{f:04d}.png"))
        elif (not pedidos or f in pedidos) and not os.path.exists(ruta(f)):
            render(f)

    datos = {"slug": slug, "fps": 24, "total": total, "planos": [], "anclas": anclas}
    ini = 0
    for p in planos:
        datos["planos"].append({"nombre": p["nombre"], "inicio": ini, "frames": p["frames"]})
        ini += p["frames"]
    with open(os.path.join(salida, "anclas.json"), "w", encoding="utf-8") as fh:
        json.dump(datos, fh)
    # props para Remotion = anclas + textos del ejercicio
    textos = os.path.join(AQUI, "ejercicios", slug + ".json")
    if os.path.exists(textos):
        with open(textos, encoding="utf-8") as fh:
            datos["textos"] = json.load(fh)
        with open(os.path.join(salida, "props.json"), "w", encoding="utf-8") as fh:
            json.dump(datos, fh, ensure_ascii=False)
    if modo == "prueba":
        ini = 1
        for p in planos:
            c = ini + p["frames"] // 2
            print("ANCLAS", p["nombre"], "frame", c, {k: [round(v[c - 1][0]), round(v[c - 1][1])] for k, v in anclas.items()})
            ini += p["frames"]
    if modo != "anclas":
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(salida, slug + ".blend"))
    print("HECHO", slug, modo or "completo", total, "fotogramas")
