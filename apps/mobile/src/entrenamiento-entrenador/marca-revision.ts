import {
  mejorSerieDeSesion,
  type ResultadoEntrenamiento,
  type SerieRegistrada,
} from "@alpha-omega/shared"
import { ejerciciosOrdenados } from "../entrenamiento/sesion/modelo"

/** Mismos criterios del resumen semanal, incluso si una variante se programó dos veces. */
export function localizarMarca(
  resultado: ResultadoEntrenamiento,
  marca?: string,
): { ejercicio: string; serie: string; numero: number; total: number } | null {
  if (!marca) return null
  const ocasiones = resultado.prescripcion.ejercicios.filter(
    (e) => e.ejercicioId === marca && e.compuesto && (e.seccion ?? "principal") === "principal",
  )
  if (!ocasiones.length) return null
  const hechas = new Map<string, SerieRegistrada>()
  for (const s of resultado.series) {
    if (s.hecha) hechas.set(s.serieId, { ...s.valores, hecha: true, serieId: s.serieId })
  }
  const series: SerieRegistrada[] = []
  for (const e of ocasiones) {
    for (const s of e.series) {
      const hecha = hechas.get(s.id)
      if (hecha) series.push(hecha)
    }
  }
  const mejor = mejorSerieDeSesion(series)
  if (!mejor) return null
  const ejercicio = ocasiones.find((e) => e.series.some((s) => s.id === mejor.serieId))
  if (!ejercicio) return null
  const orden = ejerciciosOrdenados(resultado.prescripcion)
  return {
    ejercicio: ejercicio.id,
    serie: mejor.serieId,
    numero: orden.findIndex((e) => e.id === ejercicio.id) + 1,
    total: orden.length,
  }
}
