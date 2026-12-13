# Peso muerto rumano con barra — bisagra de cadera con la barra pegada a las piernas.
#   bash tutorial.sh prueba peso_muerto_rumano
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

BARRA = barra()

AGARRE = 0.25  # algo más abierto que las caderas (los muslos acaban en x ≈ 0,19)
BRAZO = 0.585  # hombro → agarre, brazos casi estirados
R_BARRA = 0.014


def frente_piernas(p, z):
    """Y de la superficie delantera de las piernas (la más adelantada de las dos) a la altura z."""
    mejor = 1.0
    for lado in ("L", "R"):
        cad, rod, tob = p.punto(f"muslo.{lado}"), p.punto(f"tibia.{lado}"), p.punto(f"pie.{lado}")
        if z >= rod.z:
            t = (z - rod.z) / max(cad.z - rod.z, 1e-6)
            y, r = rod.y + (cad.y - rod.y) * t, 0.065 + (0.092 - 0.065) * min(t, 1.0)
        else:
            t = (z - tob.z) / max(rod.z - tob.z, 1e-6)
            y, r = tob.y + (rod.y - tob.y) * t, 0.044 + (0.062 - 0.044) * max(t, 0.0)
        mejor = min(mejor, y - r)
    return mejor


def pose(f, s):
    """s = 0 de pie con la barra en los muslos … 1 bisagra completa, barra a media espinilla."""
    p = Pose()
    a = 85 * s  # inclinación del tronco (casi paralelo al suelo abajo)
    p.cadera = Vector((0, 0.19 * s, -0.035 * s))  # la cadera va atrás (+Y); rodillas solo ~15° flexionadas
    p.giro("cadera", Rx(a)).giro("columna", Rx(a)).giro("pecho", Rx(a))
    p.giro("cuello", Rx(a * 0.85)).giro("cabeza", Rx(a * 0.75))  # cuello neutro, mirada algo adelantada
    p.pies_en_suelo(separacion=0.12, y=0.0, abrir=6)
    # barra: cuelga de los hombros con los brazos estirados, pero sin atravesar las piernas
    hombro = (p.punto("brazo.L") + p.punto("brazo.R")) / 2
    y, z = hombro.y, hombro.z - BRAZO
    for _ in range(4):
        y = frente_piernas(p, z) - R_BARRA - 0.012
        dy = y - hombro.y
        z = hombro.z - math.sqrt(max(BRAZO * BRAZO - dy * dy, 0.01))
    pb = Vector((0, y, z))
    mover(BARRA, f, pb)
    for lado, x in (("L", 1), ("R", -1)):
        p.mano(lado, (x * AGARRE, pb.y, pb.z), polo=(x * 0.5, 0.6, -0.3))
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    # general 3/4 por delante; objetivo desplazado para dejar al muñeco a la derecha
    plano("intro", 54, (-2.6, -3.2, 1.55), (-2.4, -2.95, 1.5), (-0.65, 0.45, 0.82), desfase=54),
    # por detrás y de lado (desde su derecha): cadera atrás y espalda recta; los discos quedan fuera del cuerpo
    plano("bisagra", 76, (-3.6, 3.17, 1.81), (-3.42, 2.99, 1.75), (0, 0.05, 0.86), desfase=0),
    # 3/4 por delante desde su izquierda: barra pegada a las piernas y rodillas
    plano("barra", 76, (2.63, -4.25, 1.35), (2.44, -4.06, 1.29), (0, 0.0, 0.84), desfase=0),
    plano("cierre", 34, (-2.6, -3.2, 1.5), (-2.95, -3.6, 1.6), (0, 0.05, 0.85), desfase=40),
]

ejecutar("peso_muerto_rumano", PLANOS, fotograma, anclas_extra={"barra": BARRA}, centro_luz=(0, 0.0, 0.8))
