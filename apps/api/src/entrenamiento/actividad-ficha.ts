import {
  ActividadFichaSchema,
  ActividadResultadosSchema,
  type ActividadResultados,
  LIMITE_FICHA,
  ResumenSesionSchema,
  type SemanaFicha,
} from "@alpha-omega/shared"
import { Prisma, type SesionProgramada } from "@prisma/client"
import { agendaPublica, fechaSql, sumarDias } from "../agenda/fechas.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

type Actividad = {
  entregas: unknown
  total: number
  abiertos: number
  ultimo: Date | null
  atendido: Date | null
}
type Fila = SesionProgramada & { nombre: unknown; version: number; enviadoEn: Date | null }

/** Proyección para un entrenador autorizado. No lee los borradores, notas ni valores de las series.
 * El orden y el límite son los mismos que aplica resultados(). Las entregas son inmutables.
 * Los avisos solo admiten altas y respuestas, por eso basta con sus totales y fechas.
 */
export async function actividadResultados(
  prisma: PrismaService,
  clienteId: string,
  limite: number,
  conAvisos: boolean,
): Promise<ActividadResultados | null> {
  const avisos = conAvisos
    ? Prisma.sql`CROSS JOIN LATERAL (
      SELECT count(*)::integer AS total,
             (count(*) FILTER (WHERE estado='abierta'))::integer AS abiertos,
             max("creadaEn") AS ultimo, max("atendidaEn") AS atendido
      FROM molestias WHERE "clienteId"=u.id
    ) m`
    : Prisma.empty
  const [datos] = await prisma.$queryRaw<Actividad[]>`
    SELECT coalesce((
      SELECT jsonb_agg(jsonb_build_array(e.id,e.revision) ORDER BY e."enviadoEn" DESC, e.id)
      FROM (
        SELECT s.id,s."enviadoEn",a.revision
        FROM sesiones_entrenamiento s
        JOIN sesiones_programadas a ON a.id=s.id AND a."clienteId"=s."clienteId"
        WHERE s."clienteId"=u.id AND s.resultado IS NOT NULL
        ORDER BY s."enviadoEn" DESC, s.id ASC
        LIMIT ${limite}
      ) e
    ),'[]'::jsonb) AS entregas ${conAvisos ? Prisma.sql`, m.*` : Prisma.empty}
    FROM usuarios u
    ${avisos}
    WHERE u.id=${clienteId} AND u.rol='cliente'`
  if (!datos) return null
  if (!conAvisos) return ActividadResultadosSchema.parse({ entregas: datos.entregas })
  return ActividadFichaSchema.parse({
    entregas: datos.entregas,
    avisos: {
      total: datos.total,
      abiertos: datos.abiertos,
      ultimo: datos.ultimo?.toISOString() ?? null,
      atendido: datos.atendido?.toISOString() ?? null,
    },
  })
}

export async function actividadFicha(
  prisma: PrismaService,
  clienteId: string,
  lunes: string,
): Promise<SemanaFicha | null> {
  const actividad = await actividadResultados(prisma, clienteId, LIMITE_FICHA, true)
  if (!actividad?.avisos) return null
  const filas = await prisma.$queryRaw<Fila[]>`
    SELECT a.id, a."clienteId", a."fechaOriginal", a."fechaActual", a.estado::text,
           a.revision, s.version, s.prescripcion -> 'nombre' AS nombre, s."enviadoEn"
    FROM sesiones_programadas a
    JOIN sesiones_entrenamiento s ON s.id = a.id AND s."clienteId" = a."clienteId"
    WHERE a."clienteId" = ${clienteId}
      AND a."fechaActual" >= ${fechaSql(lunes)} AND a."fechaActual" < ${fechaSql(sumarDias(lunes, 7))}
    ORDER BY a."fechaActual", a.id`
  const sesiones = filas.map((fila) => ({
    agenda: agendaPublica(fila),
    nombre: leerDocumento(fila.nombre, ResumenSesionSchema.shape.nombre, fila.version),
    enviadoEn: fila.enviadoEn?.toISOString() ?? null,
  }))
  return {
    sesiones,
    total: sesiones.length,
    actividad: { entregas: actividad.entregas, avisos: actividad.avisos },
  }
}
