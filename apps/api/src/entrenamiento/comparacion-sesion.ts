import { InternalServerErrorException } from "@nestjs/common"
import {
  comparacionDeRevision,
  ComparacionRevisionSchema,
  ResultadoEntrenamientoSchema,
  type ComparacionRevision,
  type ResultadoEntrenamiento,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

type Origen = {
  clienteId: string
  fechaActual: Date
  enviadoEn: Date
  resultado: ResultadoEntrenamiento
}

type Anterior = {
  id: string
  fechaActual: Date
  resultado: Prisma.JsonValue
  version: number
}

export function resultadoDeSesion(
  id: string,
  valor: Prisma.JsonValue,
  version: number,
): ResultadoEntrenamiento {
  const resultado = leerDocumento(valor, ResultadoEntrenamientoSchema, version)
  if (resultado.sesionId !== id)
    throw new InternalServerErrorException("El resultado no corresponde a esta sesión")
  return resultado
}

/** Mismo orden y límite que la revisión. Los bloques auxiliares no cuentan,
 * dos apariciones de un ejercicio en la misma sesión cuentan una sola vez
 * y una aparición omitida sí cuenta, porque interrumpe la comparación. */
export async function compararSesion(
  db: PrismaService,
  { clienteId, fechaActual, enviadoEn, resultado }: Origen,
): Promise<ComparacionRevision> {
  const ids = [
    ...new Set(
      resultado.prescripcion.ejercicios
        .filter((e) => (e.seccion ?? "principal") === "principal")
        .map((e) => e.ejercicioId),
    ),
  ]
  const anteriores = ids.length
    ? await db.$queryRaw<Anterior[]>`
 WITH candidatas AS MATERIALIZED (
    SELECT s.id, a."fechaActual", s."enviadoEn", s.version, s.resultado
    FROM sesiones_entrenamiento s
    JOIN sesiones_programadas a ON a.id=s.id AND a."clienteId"=s."clienteId"
    WHERE s."clienteId"=${clienteId} AND s."enviadoEn" IS NOT NULL AND s.resultado IS NOT NULL
      AND (a."fechaActual",s."enviadoEn",s.id) < (${fechaActual}::date,${enviadoEn}::timestamp,${resultado.sesionId})
      AND EXISTS (
        SELECT FROM referencias_ejercicio r
        WHERE r."sesionId"=s.id AND r."ejercicioId" IN (${Prisma.join(ids)})
      )
    ORDER BY a."fechaActual" DESC, s."enviadoEn" DESC, s.id DESC
    LIMIT 59
  ), apariciones AS (
    SELECT c.id, ROW_NUMBER() OVER (
      PARTITION BY e."ejercicioId" ORDER BY c."fechaActual" DESC, c."enviadoEn" DESC, c.id DESC
    ) AS lugar
    FROM candidatas c
    CROSS JOIN LATERAL (
      SELECT DISTINCT x."ejercicioId"
      FROM jsonb_to_recordset(c.resultado #> '{prescripcion,ejercicios}') AS x("ejercicioId" text, seccion text)
      WHERE COALESCE(x.seccion,'principal')='principal' AND x."ejercicioId" IN (${Prisma.join(ids)})
    ) e
  )
  SELECT c.id, c."fechaActual", c.version, c.resultado
  FROM candidatas c WHERE c.id IN (SELECT id FROM apariciones WHERE lugar <= 2)
 `
    : []
  const agenda = (valor: Date) => ({ fechaActual: valor.toISOString().slice(0, 10) })
  return ComparacionRevisionSchema.parse(
    comparacionDeRevision(resultado.sesionId, [
      { agenda: agenda(fechaActual), resultado },
      ...anteriores.map((fila) => ({
        agenda: agenda(fila.fechaActual),
        resultado: resultadoDeSesion(fila.id, fila.resultado, fila.version),
      })),
    ]),
  )
}
