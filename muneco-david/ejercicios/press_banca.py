# Press banca — ejemplo de referencia de un tutorial corto (10 s, horizontal).
#   MODO=prueba blender --background --python ejercicios/press_banca.py
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

banco(y_centro=0.40, alto=0.45)
BARRA = barra()

Z = 0.45 + 0.125  # altura del eje del tronco tumbado sobre el banco
AGARRE = 0.33
ARRIBA = Vector((0, 0.44, Z + 0.555))  # brazos extendidos, barra sobre los hombros
ABAJO = Vector((0, 0.37, Z + 0.17))  # barra en el pecho bajo


def pose(f, s):
    """s = 0 brazos extendidos … 1 barra en el pecho."""
    p = Pose()
    p.giro("raiz", Rx(-90))  # tumbado boca arriba, cabeza hacia +Y
    p.cadera = Vector((0, -0.93, Z))  # la cadera queda en (0, 0, Z)
    pb = ARRIBA.lerp(ABAJO, s)
    mover(BARRA, f, pb)
    for lado, x in (("L", 1), ("R", -1)):
        p.pie(lado, (x * 0.20, -0.34, TOBILLO), polo=(x * 0.3, -0.3, 1), giro_pie=Rz(x * 16))
        p.mano(lado, (x * AGARRE, pb.y, pb.z), polo=(x * 1.0, -0.75, -0.45))  # codos a ~45° del tronco
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    # general: el objetivo está desplazado para dejar al muñeco a la derecha y el título a la izquierda
    plano("intro", 54, (2.6, -2.9, 1.7), (2.3, -2.6, 1.6), (-0.55, -0.25, 0.50), desfase=54),
    plano("bajada", 76, (-1.9, 2.7, 2.0), (-1.7, 2.5, 1.9), (0, 0.20, 0.72), desfase=0),
    plano("empuje", 76, (-3.2, -2.0, 1.4), (-3.0, -1.9, 1.35), (0, 0.20, 0.60), desfase=36),
    plano("cierre", 34, (2.3, -2.6, 1.6), (2.7, -3.0, 1.8), (0, 0.20, 0.50), desfase=40),
]

ejecutar("press_banca", PLANOS, fotograma, anclas_extra={"barra": BARRA}, centro_luz=(0, 0.25, 0.62))
