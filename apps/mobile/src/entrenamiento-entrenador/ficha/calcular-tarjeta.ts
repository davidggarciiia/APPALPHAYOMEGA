import type { ResultadoEntrenamiento } from "@alpha-omega/shared"
import { textoDeResumen } from "../ficha-modelo"

type Estado = "hecha" | "omitida" | "sin hacer" | "sin RIR" | "fuera de objetivo"
type Tarjeta = {
  resumen: string
  series: { id: string; estado: Estado }[]
  bajas: number
  fuera: number
  omitidas: number
  sinRir: number
  sube: boolean
  completa: boolean
}

// En sesiones largas el historial solo muestra los totales. El detalle conserva cada serie.
const MAXIMO_INDICADORES = 10

export function calcularTarjeta(resultado: ResultadoEntrenamiento): Tarjeta {
  const reales = new Map<string, ResultadoEntrenamiento["series"][number]>()
  for (const serie of resultado.series) reales.set(serie.serieId, serie)
  const series: Tarjeta["series"] = []
  let total = 0,
    hechas = 0,
    bajas = 0,
    fuera = 0,
    omitidas = 0,
    sinRir = 0
  let sube = false
  for (const ejercicio of resultado.prescripcion.ejercicios) {
    if ((ejercicio.seccion ?? "principal") !== "principal") continue
    for (const objetivo of ejercicio.series) {
      total++
      const real = reales.get(objetivo.id)
      let estado: Estado
      if (!real?.hecha) {
        estado = real?.omitida ? "omitida" : "sin hacer"
        if (real?.omitida) omitidas++
      } else {
        hechas++
        const valor = real.valores
        if (valor.pesoKg != null && objetivo.pesoKg != null && valor.pesoKg > objetivo.pesoKg)
          sube = true
        const rirBajo = valor.rir != null && ejercicio.rir != null && valor.rir < ejercicio.rir.min
        const dosisBaja =
          valor.tipoMedicion !== objetivo.tipoMedicion ||
          (valor.tipoMedicion === "repeticiones" &&
            objetivo.tipoMedicion === "repeticiones" &&
            valor.repeticiones < objetivo.repeticiones) ||
          (valor.tipoMedicion === "tiempo" &&
            objetivo.tipoMedicion === "tiempo" &&
            valor.segundos < objetivo.segundos) ||
          (valor.tipoMedicion === "distancia" &&
            objetivo.tipoMedicion === "distancia" &&
            valor.metros < objetivo.metros)
        if (rirBajo || dosisBaja) {
          estado = "fuera de objetivo"
          if (rirBajo) bajas++
          else fuera++
        } else if (ejercicio.rir && valor.rir == null) {
          estado = "sin RIR"
          sinRir++
        } else estado = "hecha"
      }
      if (total <= MAXIMO_INDICADORES) series.push({ id: objetivo.id, estado })
    }
  }
  const completa = total > 0 && hechas === total && bajas + fuera + sinRir === 0
  return {
    resumen: textoDeResumen(resultado, hechas, total),
    series: completa || total > MAXIMO_INDICADORES ? [] : series,
    bajas,
    fuera,
    omitidas,
    sube,
    sinRir,
    completa,
  }
}
