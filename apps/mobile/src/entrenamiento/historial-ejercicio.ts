import type { AjustesDeFase, EjercicioPrescrito, ListadoResultados } from "@alpha-omega/shared"
import {
  MAX_SESIONES,
  type SerieDeHistorial,
  type SesionDeHistorial,
} from "./sesion/progreso-personal"

export type Historial = ReadonlyMap<string, readonly SesionDeHistorial[]>

export function faseEspecial(ajustes?: AjustesDeFase): boolean {
  return (ajustes?.factorSeries ?? 1) < 1 || (ajustes?.factorCarga ?? 1) !== 1
}

/** Dos apariciones no permiten saber con cuál comparar la de hoy. */
export function ejerciciosUnicos(ejercicios: readonly EjercicioPrescrito[]): EjercicioPrescrito[] {
  const porId = new Map<string, EjercicioPrescrito | null>()
  for (const ejercicio of ejercicios) {
    const id = ejercicio.ejercicioId
    porId.set(id, porId.has(id) ? null : ejercicio)
  }
  return [...porId.values()].filter(
    (e): e is EjercicioPrescrito => e !== null && (e.seccion ?? "principal") === "principal",
  )
}

/** La posición sale de la pauta, incluso si se omitió una serie intermedia. */
export function historialPorEjercicio(
  { resultados }: ListadoResultados,
  clienteId: string,
  sesionId: string,
): Map<string, SesionDeHistorial[]> {
  const historial = new Map<string, SesionDeHistorial[]>()
  const recientes = [...resultados].sort(
    (a, b) =>
      b.agenda.fechaActual.localeCompare(a.agenda.fechaActual) ||
      b.resultado.enviadoEn.localeCompare(a.resultado.enviadoEn),
  )
  for (const { agenda, resultado } of recientes) {
    if (
      agenda.clienteId !== clienteId ||
      agenda.id === sesionId ||
      resultado.sesionId !== agenda.id
    )
      continue
    const { prescripcion, checkin } = resultado
    const especial = faseEspecial(prescripcion.fase?.ajustes)
    const pendientes = ejerciciosUnicos(prescripcion.ejercicios).filter(
      (e) => (historial.get(e.ejercicioId)?.length ?? 0) < MAX_SESIONES,
    )
    if (!pendientes.length) continue
    const reales = new Map(resultado.series.map((s) => [s.serieId, s]))
    for (const prescrito of pendientes) {
      const id = prescrito.ejercicioId
      const series: SerieDeHistorial[] = []
      for (const [i, pauta] of prescrito.series.entries()) {
        const real = reales.get(pauta.id)
        if (
          pauta.tipoMedicion !== "repeticiones" ||
          !real?.hecha ||
          real.valores.tipoMedicion !== "repeticiones"
        )
          continue
        const { pesoKg, repeticiones, rir } = real.valores
        series.push({ numero: i + 1, pesoKg, reps: repeticiones, rir: rir ?? null })
      }
      if (!series.length) continue
      const sesiones = historial.get(id) ?? []
      sesiones.push({ fecha: agenda.fechaActual, prescrito, series, especial, checkin })
      historial.set(id, sesiones)
    }
  }
  for (const sesiones of historial.values()) sesiones.reverse()
  return historial
}
