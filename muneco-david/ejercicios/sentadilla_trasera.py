# Sentadilla trasera con barra — tutorial corto (10 s, horizontal).
#   bash tutorial.sh prueba sentadilla_trasera
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

BARRA = barra()

PIES_X = 0.17  # tobillos a la anchura de los hombros
ABRIR = 20  # puntas algo abiertas
MEDIO_PIE = -0.045  # Y del centro del pie (tobillo en 0, punta en -0.16)
AGARRE = 0.42  # manos algo por fuera de los hombros
# barra sobre los trapecios: respecto a la cabeza del hueso pecho, en sus ejes (detrás y por encima de los hombros)
BARRA_LOCAL = Vector((0, 0.095, 0.22))
ABAJO = Vector((0, 0.20, -0.47))  # desplazamiento de la cadera con los muslos paralelos


def tronco(p, inclinacion):
    for h in ("cadera", "columna", "pecho"):
        p.giro(h, Rx(inclinacion))  # espalda neutra: recta de la pelvis al pecho
    p.giro("cuello", Rx(inclinacion * 0.55))
    p.giro("cabeza", Rx(inclinacion * 0.35))  # mirada al frente y algo abajo


def punto_barra(p, inclinacion):
    return p.punto("pecho") + Rx(inclinacion) @ BARRA_LOCAL


def pose(f, s):
    """s = 0 de pie … 1 abajo, muslos paralelos al suelo."""
    p = Pose()
    p.cadera = Vector((0, 0, 0)).lerp(ABAJO, s)
    # inclinación del tronco que deja la barra justo sobre el centro del pie
    lo, hi = 0.0, 70.0
    for _ in range(30):
        m = (lo + hi) / 2
        tronco(p, m)
        if punto_barra(p, m).y > MEDIO_PIE:
            lo = m
        else:
            hi = m
    inc = (lo + hi) / 2
    tronco(p, inc)
    pb = punto_barra(p, inc)
    mover(BARRA, f, pb)
    for lado, x in (("L", 1), ("R", -1)):
        a = math.radians(ABRIR)
        # rodillas en la dirección de las puntas (hacia fuera), nunca hacia dentro
        p.pie(lado, (x * PIES_X, 0, TOBILLO), polo=(x * math.sin(a) * 1.3, -1, 0.1), giro_pie=Rz(x * ABRIR))
        p.mano(lado, (x * AGARRE, pb.y + 0.005, pb.z), polo=(x * 0.35, 0.9, -1))  # codos abajo y atrás
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    # general: objetivo desplazado para dejar al muñeco a la derecha y el título a la izquierda
    plano("intro", 54, (2.5, -3.3, 1.5), (2.25, -3.0, 1.45), (-0.75, 0, 0.85), desfase=54),
    # tres cuartos por detrás: barra sobre los trapecios, cadera atrás y abajo, barra sobre el centro del pie, muslos paralelos (abajo a mitad de plano)
    plano("bajada", 76, (-3.4, 3.1, 1.6), (-3.22, 2.93, 1.55), (0, 0.05, 0.88), desfase=67),
    # tres cuartos por delante: rodillas siguiendo las puntas y talones en el suelo al empezar a subir
    plano("subida", 76, (2.65, -4.0, 1.05), (2.48, -3.78, 1.05), (0, 0, 0.88), desfase=2),
    plano("cierre", 34, (2.25, -3.0, 1.45), (2.6, -3.4, 1.6), (0, 0, 0.85), desfase=40),
]

ejecutar("sentadilla_trasera", PLANOS, fotograma, anclas_extra={"barra": BARRA}, centro_luz=(0, 0, 0.9))
