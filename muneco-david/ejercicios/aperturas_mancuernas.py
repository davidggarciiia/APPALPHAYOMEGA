# Aperturas con mancuernas — tutorial corto (10 s, horizontal).
#   MODO=prueba blender --background --python ejercicios/aperturas_mancuernas.py
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

banco(y_centro=0.40, alto=0.45)
MANC = {"L": mancuerna(), "R": mancuerna()}

Z = 0.45 + 0.125  # altura del eje del tronco tumbado sobre el banco
Y_MANOS = 0.44  # manos a la altura del pecho, justo por debajo de la línea de los hombros
ANG_ARRIBA, ANG_ABAJO = -11, 82  # ángulo del brazo respecto a la vertical (arriba: mancuernas juntas sobre el pecho)
R_ARRIBA, R_ABAJO = 0.54, 0.52  # distancia hombro→agarre (codos siempre algo flexionados)


def pose(f, s):
    """s = 0 mancuernas juntas arriba … 1 brazos abiertos a la altura del pecho."""
    p = Pose()
    p.giro("raiz", Rx(-90))  # tumbado boca arriba, cabeza hacia +Y
    p.cadera = Vector((0, -0.93, Z))  # la cadera queda en (0, 0, Z)
    for lado, x in (("L", 1), ("R", -1)):
        p.pie(lado, (x * 0.20, -0.34, TOBILLO), polo=(x * 0.3, -0.3, 1), giro_pie=Rz(x * 16))
    a = math.radians(ANG_ARRIBA + (ANG_ABAJO - ANG_ARRIBA) * s)
    r = R_ARRIBA + (R_ABAJO - R_ARRIBA) * s
    for lado, x in (("L", 1), ("R", -1)):
        h = p.punto(f"brazo.{lado}")
        agarre = Vector((h.x + x * r * math.sin(a), Y_MANOS, h.z + r * math.cos(a)))
        fin = p.mano(lado, agarre, polo=(x * 0.6, -0.3, -1))  # codos hacia fuera y abajo
        mover(MANC[lado], f, fin, Rz(90))  # mango a lo largo de Y
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    plano("intro", 54, (2.6, -2.9, 1.7), (2.3, -2.6, 1.6), (-0.55, -0.25, 0.50), desfase=54),
    plano("apertura", 76, (0.55, -2.5, 3.3), (0.4, -2.35, 3.25), (0, 0.14, 0.40), focal=32, desfase=-5),
    plano("subida", 76, (-3.3, -1.3, 1.5), (-3.15, -1.15, 1.45), (0, 0.05, 0.54), desfase=28),
    plano("cierre", 34, (2.3, -2.6, 1.6), (2.7, -3.0, 1.8), (0, 0.20, 0.50), desfase=40),
]

ejecutar("aperturas_mancuernas", PLANOS, fotograma,
         anclas_extra={"mancuerna.L": MANC["L"], "mancuerna.R": MANC["R"]}, centro_luz=(0, 0.25, 0.62))
