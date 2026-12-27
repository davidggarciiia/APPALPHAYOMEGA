import { InternalServerErrorException } from "@nestjs/common"
import {
  estimar1RM,
  mejorSerieDeSesion,
  ResultadoSerieSchema,
  type ProgresionFuerza,
  type SerieRegistrada,
} from "@alpha-omega/shared"
import { z } from "zod"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

type Fila = {
  id: string | null
  version: number
  fechaActual: Date
  valida: boolean
  ejercicios: unknown
  series: unknown
}
const DocumentoFuerza = z.strictObject({
  ejercicios: z
    .array(z.tuple([z.uuid(), z.string().trim().min(1).max(120), z.array(z.uuid()).min(1).max(30)]))
    .max(40),
  series: z.array(ResultadoSerieSchema).min(1).max(1200),
})

/** Solo para un cliente ya autorizado. Las versiones y los valores usados por la
 * gráfica se validan como en el resto de lecturas. El histórico no necesita
 * transportar indicaciones, notas ni valores de la pauta desde PostgreSQL.
 */
export async function leerFuerza(
  prisma: PrismaService,
  clienteId: string,
  conRir: boolean,
): Promise<ProgresionFuerza | null> {
  const filas = await prisma.$queryRaw<Fila[]>`
    SELECT s.id,s.version,s."fechaActual",
        (r."sesionId" = s.id AND jsonb_array_length(r.prescripcion->'ejercicios') BETWEEN 1 AND 40) AS valida,
        COALESCE((
          SELECT json_agg(json_build_array(
             e.dato->>'ejercicioId', e.dato->>'nombre',
             jsonb_path_query_array(e.dato,'$.series[*].id')
          ) ORDER BY e.orden)
          FROM jsonb_array_elements(r.prescripcion->'ejercicios')
               WITH ORDINALITY AS e(dato,orden)
          WHERE COALESCE(e.dato->>'seccion','principal')='principal'
        ),'[]'::json) AS ejercicios,
        r.series
    FROM usuarios u
    LEFT JOIN LATERAL (
      SELECT t.id,t.version,t.resultado,a."fechaActual",t."enviadoEn"
      FROM sesiones_entrenamiento t
      JOIN sesiones_programadas a ON a.id=t.id AND a."clienteId"=t."clienteId"
      WHERE t."clienteId"=u.id AND t.resultado IS NOT NULL
      ORDER BY a."fechaActual" DESC,t."enviadoEn" DESC NULLS LAST,t.id ASC LIMIT 200
    ) s ON true
    LEFT JOIN LATERAL jsonb_to_record(s.resultado) AS r("sesionId" text, prescripcion jsonb, series jsonb) ON true
    WHERE u.id=${clienteId} AND u.rol='cliente'
    ORDER BY s."fechaActual" ASC,s."enviadoEn" ASC NULLS FIRST,s.id DESC
  `
  if (!filas.length) return null
  const porEjercicio = new Map<string, ProgresionFuerza["ejercicios"][number]>()
  for (const fila of filas) {
    // La unión izquierda distingue un cliente sin sesiones de un cliente inexistente.
    if (fila.id === null) continue
    if (!fila.valida)
      throw new InternalServerErrorException("No se puede asociar el resultado a la sesión")
    const { series, ejercicios } = leerDocumento(
      { ejercicios: fila.ejercicios, series: fila.series },
      DocumentoFuerza,
      fila.version,
    )
    const porId = new Map(series.map((s) => [s.serieId, s]))
    if (porId.size !== series.length)
      throw new InternalServerErrorException("Series duplicadas en el resultado")
    const fecha = fila.fechaActual.toISOString().slice(0, 10)
    // Recorrer la pauta, no el orden de envío. Si se repite el ejercicio se
    // agrupan sus series y el primer empate completo conserva su propio RIR.
    const bloques = new Map<string, { nombre: string; series: SerieRegistrada[] }>()
    for (const [ejercicioId, nombre, ids] of ejercicios) {
      const bloque = bloques.get(ejercicioId) ?? { nombre, series: [] }
      for (const serieId of ids) {
        const serie = porId.get(serieId)
        if (!serie) throw new InternalServerErrorException("Serie ausente en el resultado")
        porId.delete(serieId)
        if (serie.hecha) bloque.series.push({ serieId, hecha: true, ...serie.valores })
      }
      bloques.set(ejercicioId, bloque)
    }
    for (const [ejercicioId, bloque] of bloques) {
      const mejor = mejorSerieDeSesion(bloque.series)
      const estimado = estimar1RM(mejor)
      if (!mejor || estimado === null) continue
      const entrada = porEjercicio.get(ejercicioId) ?? {
        ejercicioId,
        nombre: bloque.nombre,
        puntos: [],
      }
      entrada.nombre = bloque.nombre
      entrada.puntos.push({
        fecha,
        pesoKg: mejor.pesoKg!,
        repeticiones: mejor.repeticiones!,
        estimado,
        ...(conRir ? { rir: mejor.rir ?? null } : {}),
      })
      porEjercicio.set(ejercicioId, entrada)
    }
  }
  return {
    ejercicios: [...porEjercicio.values()].sort((a, b) => b.puntos.length - a.puntos.length),
  }
}
