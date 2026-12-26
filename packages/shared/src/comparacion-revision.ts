import { z } from "zod"
import { FechaAgendaSchema, RevisionSchema } from "./agenda"
import type { ResultadoEntrenamiento, SerieRegistrada } from "./entrenamiento"
import { estadoDeProgresion, mejorSerieDeSesion, type SesionDeProgresion } from "./progresion"

const MarcaDeRevisionSchema = z.strictObject({
  fecha: FechaAgendaSchema,
  pesoKg: z.number().positive().max(1000),
  repeticiones: z.number().int().min(1).max(10000),
  rir: z.number().int().min(0).max(5).nullable(),
  rirFinal: z.number().int().min(0).max(5).optional(),
})

const ComparacionEjercicioSchema = z.strictObject({
  ejercicioId: z.uuid(),
  serieId: z.uuid(),
  estado: z.enum(["Progresa", "Estancado", "Baja"]).nullable(),
  /** Primero la marca revisada, luego las anteriores, en orden de agenda. */
  marcas: z.array(MarcaDeRevisionSchema).min(2).max(3),
})
export type ComparacionEjercicio = z.infer<typeof ComparacionEjercicioSchema>

export const ComparacionRevisionSchema = z.strictObject({
  sesionId: z.uuid(),
  revisionPrescripcion: RevisionSchema,
  ejercicios: z.array(ComparacionEjercicioSchema).max(40),
})
export type ComparacionRevision = z.infer<typeof ComparacionRevisionSchema>

type SesionComparada = SesionDeProgresion & { finales: ReadonlyMap<string, number> }

type Entrada = {
  agenda: { fechaActual: string }
  resultado: ResultadoEntrenamiento
}

/** Una referencia por movimiento, uniendo sus apariciones del bloque principal.
 * Si faltan las series en una sesión del ejercicio se corta la racha. */
export function comparacionDeRevision(
  sesionId: string,
  entradas: readonly Entrada[],
): ComparacionRevision | null {
  const ordenadas = [...entradas].sort(
    (a, b) =>
      b.agenda.fechaActual.localeCompare(a.agenda.fechaActual) ||
      Date.parse(b.resultado.enviadoEn) - Date.parse(a.resultado.enviadoEn) ||
      b.resultado.sesionId.localeCompare(a.resultado.sesionId),
  )
  const inicio = ordenadas.findIndex((e) => e.resultado.sesionId === sesionId)
  if (inicio < 0) return null
  const actual = ordenadas[inicio]!.resultado
  const porMovimiento = new Map<string, SesionComparada[]>()
  for (const e of actual.prescripcion.ejercicios)
    if ((e.seccion ?? "principal") === "principal") porMovimiento.set(e.ejercicioId, [])

  for (const { agenda, resultado } of ordenadas.slice(inicio)) {
    const porSerie = new Map(resultado.series.map((s) => [s.serieId, s]))
    const conjuntas = new Map<string, SerieRegistrada[]>()
    const finales = new Map<string, number>()
    for (const e of resultado.prescripcion.ejercicios) {
      const historial = porMovimiento.get(e.ejercicioId)
      if (!historial || historial.length >= 3 || (e.seccion ?? "principal") !== "principal")
        continue
      const grupo = conjuntas.get(e.ejercicioId) ?? []
      let final: number | null = null
      for (const serie of e.series) {
        const real = porSerie.get(serie.id)
        if (!real?.hecha) continue
        final = real.valores.rir ?? null
        const rir =
          e.modoRir === "alFinalizarEjercicio" || e.modoRir === "desactivado" ? null : final
        grupo.push({ serieId: serie.id, hecha: true, ...real.valores, rir })
      }
      // El esfuerzo del ejercicio puede estar anotado en una serie distinta
      // de la de mayor carga. Solo se indica para esta aparición en la pauta.
      if (e.modoRir === "alFinalizarEjercicio" && final !== null)
        for (const serie of e.series) finales.set(serie.id, final)
      conjuntas.set(e.ejercicioId, grupo)
    }
    for (const [id, series] of conjuntas) {
      porMovimiento.get(id)!.push({
        fecha: agenda.fechaActual,
        enviadoEn: resultado.enviadoEn,
        sesionId: resultado.sesionId,
        series,
        finales,
      })
    }
  }

  const ejercicios: ComparacionEjercicio[] = []
  for (const [ejercicioId, sesiones] of porMovimiento) {
    const marcas: ComparacionEjercicio["marcas"] = []
    let serieId: string | undefined
    for (const sesion of sesiones) {
      const mejor = mejorSerieDeSesion(sesion.series)
      if (!mejor || mejor.pesoKg === null || mejor.repeticiones === null) break
      serieId ??= mejor.serieId
      marcas.push({
        fecha: sesion.fecha,
        pesoKg: mejor.pesoKg,
        repeticiones: mejor.repeticiones,
        rir: mejor.rir ?? null,
        ...(sesion.finales.has(mejor.serieId) && { rirFinal: sesion.finales.get(mejor.serieId) }),
      })
    }
    if (serieId && marcas.length > 1)
      ejercicios.push({ ejercicioId, serieId, estado: estadoDeProgresion(sesiones), marcas })
  }
  return { sesionId, revisionPrescripcion: actual.revisionPrescripcion, ejercicios }
}
