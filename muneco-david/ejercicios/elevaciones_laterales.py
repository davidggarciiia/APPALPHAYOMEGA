# Elevaciones laterales con mancuernas — tutorial corto (10 s, horizontal).
#   MODO=prueba blender --background --python ejercicios/elevaciones_laterales.py
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

MANC = {"L": mancuerna(), "R": mancuerna()}
GIRO_MANC = Rz(90)  # mango a lo largo de Y: perpendicular al brazo, agarre neutro

R_AGARRE = 0.56  # hombro→agarre (< 0,59): codos ligeramente flexionados todo el recorrido
ABAJO, ARRIBA = 8.0, 86.0  # grados del brazo respecto a la vertical (abajo: mancuernas junto a los muslos)


def pose(f, s):
    """s = 0 brazos abajo, mancuernas a los lados de los muslos … 1 brazos a la altura de los hombros."""
    p = Pose()
    p.cadera = Vector((0, 0, -0.012))  # rodillas apenas desbloqueadas
    p.pies_en_suelo(separacion=0.12, abrir=8)
    th = math.radians(ABAJO + (ARRIBA - ABAJO) * s)
    for lado, x in (("L", 1), ("R", -1)):
        hombro = p.punto(f"brazo.{lado}")
        # arco en el plano lateral, un poco por delante del tronco (plano de la escápula)
        objetivo = hombro + R_AGARRE * Vector((x * math.sin(th), -0.10 - 0.12 * math.sin(th), -math.cos(th))).normalized()
        polo = (x * math.cos(th), 0.45, math.sin(th) + 0.15)  # codo hacia fuera y atrás; arriba, el codo encima de la mano
        fin = p.mano(lado, objetivo, polo=polo)
        mover(MANC[lado], f, fin, GIRO_MANC)
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    # general: el objetivo está desplazado para dejar al muñeco a la derecha y el título a la izquierda
    plano("intro", 54, (2.7, -4.0, 1.6), (2.4, -3.8, 1.55), (-1.05, 0, 0.92), desfase=54),
    plano("subida", 76, (0.5, -4.6, 1.25), (0.3, -4.4, 1.25), (0, 0, 0.90), focal=32, desfase=67),
    plano("bajada", 76, (-1.9, -3.9, 1.45), (-1.75, -3.7, 1.4), (0, 0, 0.90), focal=30, desfase=10),
    plano("cierre", 34, (2.1, -3.4, 1.55), (2.5, -3.8, 1.7), (0, 0, 0.90), desfase=40),
]

ejecutar("elevaciones_laterales", PLANOS, fotograma,
         anclas_extra={"mancuerna.L": MANC["L"], "mancuerna.R": MANC["R"]}, centro_luz=(0, 0, 1.0))
