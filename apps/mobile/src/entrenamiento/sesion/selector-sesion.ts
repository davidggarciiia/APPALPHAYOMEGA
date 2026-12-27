import type { EjercicioPrescrito, GrupoMuscular, Prescripcion } from "@alpha-omega/shared"
import { ETIQUETA_DE_GRUPO } from "../../catalogo-ejercicios/grupos"
import { normalizar } from "../../lib/busqueda"
import type { SerieReal } from "./campos-serie"
import { kg, objetivoDeSerie, tituloDeSeccion } from "./modelo"

function primeraSerie(ejercicio: EjercicioPrescrito): string {
  const primera = ejercicio.series[0]
  if (!primera) return ""
  const peso = primera.pesoKg == null ? "" : kg(primera.pesoKg) + " × "
  const medida = objetivoDeSerie(primera)
  return peso + medida + (!peso && primera.tipoMedicion === "repeticiones" ? " rep" : "")
}

type EntradaSesion = {
  posicion: number
  grupo: GrupoMuscular | undefined
  completa: boolean
  pendiente: boolean
  resumen: string
  pauta: string | null
  clave: string
}

/** Cada aparición tiene su propio número, objetivo y avance, aunque se repita la ficha. */
export function indiceDeSesion(
  orden: readonly EjercicioPrescrito[],
  zonas: ReadonlyMap<string, GrupoMuscular>,
  series: readonly SerieReal[],
): ReadonlyMap<string, EntradaSesion> {
  const registros = new Map(series.map((serie) => [serie.serieId, serie]))
  const totales = new Map<string, number>()
  for (const e of orden) totales.set(e.ejercicioId, (totales.get(e.ejercicioId) ?? 0) + 1)
  return new Map(
    orden.map((e, posicion) => {
      const grupo = zonas.get(e.ejercicioId)
      let hechas = 0
      let omitidas = 0
      for (const serie of e.series) {
        const dato = registros.get(serie.id)
        if (dato?.hecha) hechas++
        else if (dato?.omitida) omitidas++
      }
      const resumen =
        hechas +
        " de " +
        e.series.length +
        " series" +
        (omitidas ? " · " + omitidas + " sin hacer" : "")
      return [
        e.id,
        {
          posicion,
          grupo,
          completa: hechas === e.series.length,
          pendiente: hechas + omitidas < e.series.length,
          resumen,
          pauta: totales.get(e.ejercicioId)! > 1 ? primeraSerie(e) : null,
          clave: normalizar([posicion + 1, e.nombre, grupo && ETIQUETA_DE_GRUPO[grupo]].join(" ")),
        },
      ] as const
    }),
  )
}

export type FilaDeSesion = EntradaSesion & {
  numero: number
  ejercicio: EjercicioPrescrito
  seccion: NonNullable<EjercicioPrescrito["seccion"]>
  titulo: string
}

export function filasDeSesion(
  orden: readonly EjercicioPrescrito[],
  zonas: ReadonlyMap<string, GrupoMuscular>,
  series: readonly SerieReal[],
  circuito: Prescripcion["circuito"],
): FilaDeSesion[] {
  const entradas = indiceDeSesion(orden, zonas, series)
  return orden.map((ejercicio) => {
    const dato = entradas.get(ejercicio.id)!
    const seccion = ejercicio.seccion ?? "principal"
    const titulo = tituloDeSeccion(seccion, circuito)
    return {
      ...dato,
      numero: dato.posicion + 1,
      ejercicio,
      seccion,
      titulo,
      clave: dato.clave + " " + seccion + " " + normalizar(titulo),
    }
  })
}
