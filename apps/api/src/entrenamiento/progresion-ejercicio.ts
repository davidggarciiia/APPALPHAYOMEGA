import { InternalServerErrorException } from "@nestjs/common"
import {
  DetalleProgresionSchema,
  EjercicioPrescritoSchema,
  estimar1RM,
  LIMITE_FICHA,
  mejorSerieDeSesion,
  ResultadoSerieSchema,
  type DetalleProgresion,
  type SerieRegistrada,
} from "@alpha-omega/shared"
import { z } from "zod"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

type Fila = {
  nombre: string
  apellidos: string | null
  id: string | null
  version: number
  fecha: Date
  enFuerza: boolean
  reciente: boolean
  sesionId: string
  enviadoEn: string
  ejercicios: unknown
  series: unknown
}
const SeleccionSchema = z.strictObject({
  sesionId: z.uuid(),
  enviadoEn: z.iso.datetime(),
  ejercicios: z.array(EjercicioPrescritoSchema).min(1).max(40),
  series: z.array(ResultadoSerieSchema).min(1).max(1200),
})

/** Las marcas abarcan las 200 últimas fechas de agenda. El desglose abarca
 * los últimos 60 envíos. Se aplican ambos límites ANTES de buscar el ejercicio,
 * igual que al consultar las dos colecciones completas desde la ficha.
 * MATERIALIZED evita repetir la selección por cada sesión del cliente cuando
 * las estadísticas de una cuenta reciente aún estiman una sola fila. */
export async function leerProgresionEjercicio(
  prisma: PrismaService,
  clienteId: string,
  ejercicioId: string,
): Promise<DetalleProgresion | null> {
  const filas = await prisma.$queryRaw<Fila[]>`
    WITH marcas AS (
      SELECT t.id,a."fechaActual" AS fecha
      FROM sesiones_entrenamiento t
      JOIN sesiones_programadas a ON a.id=t.id AND a."clienteId"=t."clienteId"
      WHERE t."clienteId"=${clienteId} AND t.resultado IS NOT NULL
      ORDER BY a."fechaActual" DESC, t."enviadoEn" DESC NULLS LAST, t.id ASC
      LIMIT 200
    ), envios AS (
      SELECT t.id
      FROM sesiones_entrenamiento t
      WHERE t."clienteId"=${clienteId} AND t.resultado IS NOT NULL
      ORDER BY t."enviadoEn" DESC, t.id ASC
      LIMIT ${LIMITE_FICHA}
    ), elegidas AS MATERIALIZED (
      SELECT COALESCE(m.id, e.id) AS id, m.fecha, m.id IS NOT NULL AS "enFuerza", e.id IS NOT NULL AS reciente
      FROM marcas m FULL JOIN envios e USING (id)
    )
    SELECT u.nombre,u.apellidos,s.*
    FROM usuarios u
    LEFT JOIN LATERAL (
      SELECT t.id,t.version,elegidas."enFuerza",elegidas.reciente,
             COALESCE(elegidas.fecha,(SELECT a."fechaActual" FROM sesiones_programadas a WHERE a.id=t.id AND a."clienteId"=t."clienteId")) AS fecha,
             r."sesionId",r."enviadoEn",b.ejercicios,
             (
                SELECT json_agg(serie.dato)
                FROM jsonb_array_elements(r.series) AS serie(dato)
                JOIN jsonb_array_elements_text(jsonb_path_query_array(b.ejercicios,'$[*].series[*].id')) AS refs(id)
                  ON serie.dato->>'serieId'=refs.id
             ) AS series
      FROM elegidas
      JOIN sesiones_entrenamiento t ON t.id=elegidas.id AND t."clienteId"=u.id
      CROSS JOIN LATERAL jsonb_to_record(t.resultado) AS r("sesionId" text,"enviadoEn" text,prescripcion jsonb,series jsonb)
      CROSS JOIN LATERAL jsonb_path_query_array(
        r.prescripcion,'$.ejercicios[*] ? (@.ejercicioId == $id)',
        jsonb_build_object('id',${ejercicioId}::text)
      ) AS b(ejercicios)
      WHERE b.ejercicios <> '[]'::jsonb
    ) s ON true
    WHERE u.id=${clienteId} AND u.rol='cliente'
    ORDER BY s.fecha ASC,s."enviadoEn" ASC NULLS FIRST,s.id DESC
  `
  const cuenta = filas[0]
  if (!cuenta) return null
  const sesiones: DetalleProgresion["sesiones"] = []
  const puntos: DetalleProgresion["puntos"] = []
  let nombre: string | null = null
  let prescritoRecientemente = false
  for (const fila of filas) {
    if (fila.id === null) continue
    if (fila.reciente) prescritoRecientemente = true
    const seleccion = leerDocumento(
      {
        sesionId: fila.sesionId,
        enviadoEn: fila.enviadoEn,
        ejercicios: fila.ejercicios,
        series: fila.series,
      },
      SeleccionSchema,
      fila.version,
    )
    if (
      seleccion.sesionId !== fila.id ||
      seleccion.ejercicios.some((e) => e.ejercicioId !== ejercicioId)
    ) {
      throw new InternalServerErrorException("No se puede asociar el historial al ejercicio")
    }
    const ejercicios = seleccion.ejercicios
      .filter((e) => (e.seccion ?? "principal") === "principal")
      .map(({ id, ejercicioId, nombre, series, rir, calibrar, tipoCarga }) => ({
        id,
        ejercicioId,
        nombre,
        series,
        rir,
        calibrar,
        tipoCarga,
      }))
    if (!ejercicios.length) continue
    const porId = new Map(seleccion.series.map((s) => [s.serieId, s]))
    const fecha = fila.fecha.toISOString().slice(0, 10)
    const series: DetalleProgresion["sesiones"][number]["series"] = []
    const hechas: SerieRegistrada[] = []
    for (const ejercicio of ejercicios) {
      for (const pauta of ejercicio.series) {
        const serie = porId.get(pauta.id)
        if (!serie || (serie.hecha && serie.valores.tipoMedicion !== pauta.tipoMedicion)) {
          throw new InternalServerErrorException("Serie ausente o incompatible con su pauta")
        }
        porId.delete(pauta.id)
        series.push(serie)
        if (serie.hecha) hechas.push({ serieId: serie.serieId, hecha: true, ...serie.valores })
      }
    }
    if (fila.reciente)
      sesiones.push({
        sesionId: fila.id,
        fecha,
        enviadoEn: seleccion.enviadoEn,
        ejercicios,
        series,
      })
    if (fila.enFuerza) {
      const mejor = mejorSerieDeSesion(hechas)
      const estimado = estimar1RM(mejor)
      if (!mejor || estimado === null) continue
      nombre = ejercicios[0]!.nombre
      puntos.push({
        fecha,
        pesoKg: mejor.pesoKg!,
        repeticiones: mejor.repeticiones!,
        rir: mejor.rir ?? null,
        estimado,
      })
    }
  }
  sesiones.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      b.enviadoEn.localeCompare(a.enviadoEn) ||
      b.sesionId.localeCompare(a.sesionId),
  )
  // La ficha no ofrece como principal un ejercicio que ahora solo utiliza
  // como aproximación, en un circuito o en la vuelta a la calma.
  const soloAuxiliar = prescritoRecientemente && !sesiones.length
  return DetalleProgresionSchema.parse({
    cliente: { id: clienteId, nombre: cuenta.nombre, apellidos: cuenta.apellidos },
    ejercicioId,
    nombre: soloAuxiliar ? null : (nombre ?? sesiones[0]?.ejercicios[0]?.nombre ?? null),
    puntos: soloAuxiliar ? [] : puntos,
    sesiones,
  })
}
