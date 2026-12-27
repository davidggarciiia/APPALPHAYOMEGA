import type {
  EjercicioPrescrito,
  ResultadoEntrenamiento,
  ValoresEjecutados,
} from "@alpha-omega/shared"
import { ejerciciosOrdenados, tituloDeSeccion } from "../entrenamiento/sesion/modelo"
import { normalizar } from "../lib/busqueda"

export type FilaRevision = {
  ejercicio: EjercicioPrescrito
  numero: number
  seccion: string
  clave: string
  repetido: boolean
  hechas: number
  primera?: { numero: number; valores: ValoresEjecutados }
  omitidas: number
}

export type IndiceRevision = {
  filas: FilaRevision[]
  porId: ReadonlyMap<string, FilaRevision>
  hechas: number
  total: number
  extensa: boolean
}

/** Tanto el índice como el bloque se identifican por su aparición en la pauta. */
export function resumenRevision(resultado: ResultadoEntrenamiento): IndiceRevision {
  const ejercicios = ejerciciosOrdenados(resultado.prescripcion)
  const porSerie = new Map(resultado.series.map((s) => [s.serieId, s]))
  const nombres = new Map<string, number>()
  for (const e of ejercicios) nombres.set(e.nombre, (nombres.get(e.nombre) ?? 0) + 1)
  let hechas = 0,
    total = 0
  const filas = ejercicios.map((ejercicio, i): FilaRevision => {
    let primera: FilaRevision["primera"]
    let completadas = 0,
      omitidas = 0
    for (const [posicion, s] of ejercicio.series.entries()) {
      const real = porSerie.get(s.id)
      if (real?.hecha) {
        primera ??= { numero: posicion + 1, valores: real.valores }
        completadas++
      } else if (real?.omitida) omitidas++
    }
    const seccion = ejercicio.seccion ?? "principal"
    if (seccion === "principal") {
      hechas += completadas
      total += ejercicio.series.length
    }
    return {
      ejercicio,
      numero: i + 1,
      seccion: tituloDeSeccion(seccion, resultado.prescripcion.circuito),
      clave: normalizar(ejercicio.nombre),
      repetido: (nombres.get(ejercicio.nombre) ?? 0) > 1,
      hechas: completadas,
      omitidas,
      primera,
    }
  })
  return {
    filas,
    porId: new Map(filas.map((f) => [f.ejercicio.id, f])),
    hechas,
    total,
    extensa: filas.length > 8 || porSerie.size > 40,
  }
}
