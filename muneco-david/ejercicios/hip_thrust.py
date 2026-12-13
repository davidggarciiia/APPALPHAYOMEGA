# Hip thrust con barra — tutorial corto (10 s, horizontal).
#   MODO=prueba blender --background --python ejercicios/hip_thrust.py
import os, sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lib_tutorial import *

# Banco cruzado (largo a lo largo de X); el muñeco apoya las escápulas en su borde largo (y = BORDE_Y)
# con la cabeza hacia +Y y los pies hacia -Y.
ALTO_BANCO, BORDE_Y, ANCHO_BANCO, LARGO_BANCO = 0.40, 0.40, 0.32, 1.10
caja("banco", (0, BORDE_Y + ANCHO_BANCO / 2, ALTO_BANCO - 0.04), (LARGO_BANCO, ANCHO_BANCO, 0.08), "tapiz")
for x in (LARGO_BANCO / 2 - 0.12, -(LARGO_BANCO / 2 - 0.12)):
    caja("pata", (x, BORDE_Y + ANCHO_BANCO / 2, (ALTO_BANCO - 0.08) / 2), (0.06, 0.06, ALTO_BANCO - 0.08), "acero")
    caja("base", (x, BORDE_Y + ANCHO_BANCO / 2, 0.015), (0.07, 0.50, 0.03), "acero")

BARRA = barra(largo=2.20)  # barra olímpica de 2,2 m: los discos quedan más lejos del cuerpo
cilindro(0.045, 0.40, padre=BARRA, material="goma")  # almohadilla sobre la cadera

APOYO = Vector((0, BORDE_Y, ALTO_BANCO))  # punto fijo: escápulas sobre el borde del banco
ESCAPULAS = Vector((0, 0.13, 0.37))  # punto de la espalda que apoya, relativo a la cadera (de pie)
INCLINA_ABAJO = 44  # grados del tronco sobre la horizontal con la cadera abajo
PIES_Y, PIES_X = -0.40, 0.13
BARRA_REL = Vector((0, -0.19, 0.03))  # pliegue de la cadera, relativo a la cadera (de pie)
AGARRE = 0.30


def pose(f, s):
    """s = 0 cadera abajo … 1 cadera arriba (tronco y muslos en línea)."""
    th = INCLINA_ABAJO * (1 - s)
    R = Rx(-90 + th)  # tumbado boca arriba, cabeza hacia +Y y elevada `th` grados
    p = Pose()
    p.giro("raiz", R)
    cad = APOYO - R @ ESCAPULAS  # la cadera se calcula desde el apoyo fijo de las escápulas
    p.cadera = cad - R @ Vector((0, 0, 0.93))
    # barbilla metida: mirada al frente (hacia las rodillas)
    p.giro("cuello", Rx(-90 + th + 18))
    p.giro("cabeza", Rx(-90 + th + 26))
    for lado, x in (("L", 1), ("R", -1)):
        p.pie(lado, (x * PIES_X, PIES_Y, TOBILLO), polo=(x * 0.15, -0.3, 1), giro_pie=Rz(x * 6))
    pb = cad + R @ BARRA_REL
    mover(BARRA, f, pb)
    for lado, x in (("L", 1), ("R", -1)):
        p.mano(lado, (x * AGARRE, pb.y, pb.z), polo=(x * 1.0, 0.4, -0.6))
    p.aplicar(f)


def fotograma(f, plano, i):
    pose(f, repeticion(i + plano["desfase"]))


PLANOS = [
    plano("intro", 54, (2.7, -2.6, 1.6), (2.4, -2.3, 1.5), (-0.72, 0.0, 0.35), desfase=40),
    # 3/4 desde los pies, cadera abajo: se ve la espalda en el borde del banco y la barra en la cadera
    plano("apoyo", 76, (-2.3, -2.3, 1.45), (-2.15, -2.15, 1.4), (-0.1, 0.1, 0.42), desfase=28),
    # 3/4 bajo desde los pies por el lado izquierdo, cadera arriba: muslos y tronco en línea, tibias verticales
    plano("subida", 76, (1.8, -2.5, 1.05), (1.67, -2.35, 1.02), (-0.16, -0.1, 0.30), desfase=67),
    plano("cierre", 34, (2.4, -2.3, 1.5), (2.8, -2.7, 1.7), (0, 0.10, 0.35), desfase=20),
]

ejecutar("hip_thrust", PLANOS, fotograma, anclas_extra={"barra": BARRA, "apoyo": lambda f: APOYO}, centro_luz=(0, 0.1, 0.4))
