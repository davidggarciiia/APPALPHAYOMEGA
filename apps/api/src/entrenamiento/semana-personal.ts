import {
  InicioEnAgendaSchema,
  PrescripcionSchema,
  ResumenSesionSchema,
  type SemanaPersonal,
  type SesionDePauta,
} from "@alpha-omega/shared"
import { Prisma, type SesionProgramada } from "@prisma/client"
import { agendaPublica, fechaSql, sumarDias } from "../agenda/fechas.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

// Ambas lecturas consultan la misma señal. Las anotaciones sin actividad no cuentan.
const enCurso = Prisma.sql`s."enviadoEn" IS NULL AND s.borrador IS NOT NULL AND (
  s.borrador #>> '{registro,inicio}' IS NOT NULL OR
  s.borrador #>> '{registro,checkin}' IS NOT NULL OR
  s.borrador @> '{"registro":{"series":[{"hecha":true}]}}'::jsonb
)`

type Fila = SesionProgramada & {
  version: number
  nombre: unknown
  enviadoEn: Date | null
  inicio: string | null
  actualizadoEn: string | null
}

/**
 * Solo para el titular ya verificado. La mera existencia de un borrador no
 * significa que se haya empezado. Un comentario o una serie sin hacer no cuentan.
 * Postgres comprueba las señales sin transferir los documentos completos a Node.
 */
export async function semanaPersonal(
  prisma: PrismaService,
  titular: string,
  lunes: string,
): Promise<SemanaPersonal> {
  const filas = await prisma.$queryRaw<Fila[]>`
    SELECT a.id, a."clienteId", a."fechaOriginal", a."fechaActual", a.estado::text,
           a.revision, s.version, s.prescripcion -> 'nombre' AS nombre, s."enviadoEn",
           CASE WHEN s."enviadoEn" IS NULL THEN s.borrador #>> '{registro,inicio}' END AS inicio,
           CASE WHEN ${enCurso} THEN s.borrador ->> 'actualizadoEn' END AS "actualizadoEn"
    FROM sesiones_programadas a
    JOIN sesiones_entrenamiento s ON s.id = a.id AND s."clienteId" = a."clienteId"
    WHERE a."clienteId" = ${titular}
      AND a."fechaActual" >= ${fechaSql(lunes)} AND a."fechaActual" < ${fechaSql(sumarDias(lunes, 7))}
    ORDER BY a."fechaActual", a.id
  `
  const inicios: NonNullable<SemanaPersonal["inicios"]> = {}
  const sesiones = filas.map((fila) => {
    if (fila.actualizadoEn !== null) {
      // Un borrador antiguo ilegible no impide abrir las demás sesiones del día.
      const actividad = InicioEnAgendaSchema.safeParse({
        inicio: fila.inicio,
        actualizadoEn: fila.actualizadoEn,
      })
      if (actividad.success) inicios[fila.id] = actividad.data
    }
    return {
      agenda: agendaPublica(fila),
      nombre: leerDocumento(fila.nombre, ResumenSesionSchema.shape.nombre, fila.version),
      enviadoEn: fila.enviadoEn?.toISOString() ?? null,
    }
  })
  return { sesiones, total: sesiones.length, inicios }
}

type FilaPauta = SesionProgramada & {
  version: number
  prescripcion: unknown
  enviadoEn: Date | null
  empezada: boolean
}

/** Una sola lectura de las pautas. No se transfieren los borradores. */
export async function sesionesDePauta(
  prisma: PrismaService,
  titular: string,
  lunes: string,
): Promise<SesionDePauta[]> {
  const filas = await prisma.$queryRaw<FilaPauta[]>`
    SELECT a.id, a."clienteId", a."fechaOriginal", a."fechaActual", a.estado::text,
           a.revision, s.version, s.prescripcion, s."enviadoEn", (${enCurso}) AS empezada
    FROM sesiones_programadas a
    JOIN sesiones_entrenamiento s ON s.id = a.id AND s."clienteId" = a."clienteId"
    WHERE a."clienteId" = ${titular}
      AND a."fechaActual" >= ${fechaSql(lunes)} AND a."fechaActual" < ${fechaSql(sumarDias(lunes, 7))}
    ORDER BY a."fechaActual", a.id
  `
  return filas.map((fila) => ({
    agenda: agendaPublica(fila),
    prescripcion: leerDocumento(fila.prescripcion, PrescripcionSchema, fila.version),
    enviadoEn: fila.enviadoEn?.toISOString() ?? null,
    empezada: fila.empezada,
  }))
}
