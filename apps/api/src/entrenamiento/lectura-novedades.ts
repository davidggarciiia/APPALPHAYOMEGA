import { Prisma } from "@prisma/client"
import { NovedadEntrenamientoSchema, type NovedadEntrenamiento } from "@alpha-omega/shared"
import { leerDocumento } from "./documentos.js"
import { nombreDeAutor } from "./nombre-autor.js"

export type FilaNovedad = {
  id: string
  sesionId: string
  clienteId: string
  creadaEn: Date
  leidaEn: Date | null
  tipo: string
  version: number
  sesionNombre: unknown
  autorId: string
  nombre: string
  apellidos: string | null
  rol: string
}

// Los dos listados eligen la página antes de extraer el título. No viajan cargas,
// notas, borradores ni documentos completos del motor de datos al servicio.
export const CAMPOS_AVISO = Prisma.sql`
  n.id, n."sesionId", n."clienteId", n."creadaEn", n.tipo, n."autorId", l."leidaEn"`

export const DETALLE_AVISO = Prisma.sql`
  v.*, s.version, s.prescripcion -> 'nombre' AS "sesionNombre",
  a.nombre, a.apellidos, a.rol::text AS rol`

export const TITULO_Y_AUTOR = Prisma.sql`
  LEFT JOIN sesiones_entrenamiento s ON s.id = v."sesionId" AND s."clienteId" = v."clienteId"
  LEFT JOIN usuarios a ON a.id = v."autorId"`

/** El esquema de cada respuesta valida los roles y tipos de todas las filas. */
export function novedadPublica(fila: FilaNovedad): Omit<NovedadEntrenamiento, "tipo" | "autor"> & {
  tipo: string
  autor: { id: string; nombre: string; rol: string }
} {
  const nombre = nombreDeAutor(fila)
  return {
    id: fila.id,
    sesionId: fila.sesionId,
    clienteId: fila.clienteId,
    tipo: fila.tipo,
    sesionNombre: leerDocumento(
      fila.sesionNombre,
      NovedadEntrenamientoSchema.shape.sesionNombre,
      fila.version,
    ),
    autor: {
      id: fila.autorId,
      // El contrato admite 120 caracteres. Conservamos ambos extremos en nombres largos.
      nombre: nombre.length > 120 ? `${nombre.slice(0, 59)}…${nombre.slice(-60)}` : nombre,
      rol: fila.rol,
    },
    creadaEn: fila.creadaEn.toISOString(),
    leidaEn: fila.leidaEn?.toISOString() ?? null,
  }
}
