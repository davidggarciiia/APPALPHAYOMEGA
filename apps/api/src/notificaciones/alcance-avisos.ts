import { Prisma } from "@prisma/client"
import { AVISOS_SEGUIMIENTO_POR_BUZON } from "@alpha-omega/shared"

export const EN_CARTERA = Prisma.sql`c.rol = 'cliente' AND c.estado IN ('activo','pendiente')`
export const ENTRENAMIENTO = Prisma.sql`
  n."clienteId" = c.id AND n.audiencia = 'entrenador' AND n.tipo <> 'sesion_revisada'`
export const RECIBIDA = Prisma.sql`s."clienteId" = c.id AND s."recibidaEn" IS NOT NULL`

// Se limita ANTES de comprobar vigencia y lectura, igual que en /seguimiento.
export const FOTOS = Prisma.sql`LATERAL (
  SELECT s.id, s.estado, s."recibidaEn" FROM solicitudes_fotos s WHERE ${RECIBIDA}
  ORDER BY s."recibidaEn" DESC, s.id DESC LIMIT ${AVISOS_SEGUIMIENTO_POR_BUZON}
) f`
