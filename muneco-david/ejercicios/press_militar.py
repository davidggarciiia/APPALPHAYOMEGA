# Press militar de pie con barra — tutorial corto (10 s, horizontal).
#   MODO=prueba blender --background --python ejercicios/press_militar.py
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

BARRA = barra(largo=1.60)

AGARRE = 0.28  # algo más abierto que los hombros (0,215)
Z_ABAJO, Z_ARRIBA = 1.455, 1.985  # barra en las clavículas … brazos bloqueados sobre la cabeza
Y_ABAJO, Y_CARA, Y_ARRIBA = -0.175, -0.215, -0.015  # por delante del pecho, por delante de la cara, sobre la cabeza
Z_CARA = 1.84  # hasta aquí la barra sube por delante de la cara; luego entra sobre la cabeza


def trayectoria(s):
    """Centro de la barra para la fase s (0 abajo … 1 arriba)."""
    z = Z_ABAJO + (Z_ARRIBA - Z_ABAJO) * s
    if z < Z_CARA:
        y = Y_ABAJO + (Y_CARA - Y_ABAJO) * suave((z - Z_ABAJO) / 0.16)
    else:
        y = Y_CARA + (Y_ARRIBA - Y_CARA) * suave((z - Z_CARA) / (Z_ARRIBA - Z_CARA - 0.02))
    return Vector((0, y, z))


def pose(f, s):
    """s = 0 barra en la parte alta del pecho … 1 brazos bloqueados sobre la cabeza."""
    p = Pose()
    p.cadera = Vector((0, 0, -0.012))  # rodillas apenas desbloqueadas: los pies apoyan de verdad
    p.pies_en_suelo(separacion=0.12, abrir=8)
    pb = trayectoria(s)
    # la cabeza se retira mientras la barra pasa por delante de la cara y vuelve a entrar arriba
    atras = suave((pb.z - 1.47) / 0.10) * (1 - suave((pb.z - 1.87) / 0.10))
    p.giro("cuello", Rx(-8 * atras))
    p.giro("cabeza", Rx(-24 * atras))
    reales = []
    for lado, x in (("L", 1), ("R", -1)):
        # codos debajo de las muñecas y algo por delante de la barra
        reales.append(p.mano(lado, (x * AGARRE, pb.y, pb.z), polo=(x * 0.35, -0.55, -1)))
    mover(BARRA, f, ((reales[0] + reales[1]) / 2) * Vector((0, 1, 1)))
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    # general: muñeco a la derecha, título a la izquierda
    plano("intro", 54, (2.9, -4.6, 1.6), (2.6, -4.4, 1.55), (-0.85, 0, 1.05), desfase=60),
    # tres cuartos alto por la derecha: barra en las clavículas y codos bajo las muñecas (sin que el disco tape la cara)
    plano("inicio", 76, (3.6, -2.9, 2.1), (3.45, -2.75, 2.05), (0, -0.05, 1.05), desfase=36),
    # tres cuartos por delante del otro lado: brazos bloqueados con la barra sobre la cabeza
    plano("bloqueo", 76, (-3.0, -4.1, 1.5), (-2.8, -3.95, 1.5), (0, 0, 1.05), desfase=66),
    plano("cierre", 34, (2.6, -4.4, 1.55), (2.9, -4.7, 1.65), (-0.3, 0, 1.05), desfase=20),
]

ejecutar("press_militar", PLANOS, fotograma, anclas_extra={"barra": BARRA}, centro_luz=(0, 0, 1.1))
