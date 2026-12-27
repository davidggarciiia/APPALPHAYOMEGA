import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { objetivoDeSerie } from "../sesion/modelo"
import { cargaDeEjercicio, dosisDeEjercicio } from "./modelo"

type PautaDeEjercicio = { dosis: string; carga: string | null; variable: boolean }

/** Solo se acorta el resumen de la lista. Cada serie se presenta completa al abrirla. */
export function resumenDePauta(ejercicio: EjercicioPrescrito): PautaDeEjercicio {
  const { series } = ejercicio
  const primera = series[0]!
  const objetivo = objetivoDeSerie(primera)
  const cantidadVariable = series.some(
    (s) => s.tipoMedicion !== primera.tipoMedicion || objetivoDeSerie(s) !== objetivo,
  )
  const cargaVariable = series.some((s) => s.pesoKg !== primera.pesoKg)
  let dosis: string
  if (ejercicio.dosis || !cantidadVariable) dosis = dosisDeEjercicio(ejercicio)
  else if (series.every((s) => s.tipoMedicion === "repeticiones")) {
    const min = Math.min(...series.map((s) => s.repeticiones))
    const max = Math.max(...series.map((s) => s.repeticionesMax ?? s.repeticiones))
    dosis = `${min}–${max} rep`
  } else if (series.every((s) => s.tipoMedicion === "tiempo")) {
    const segundos = series.map((s) => s.segundos)
    dosis = `${Math.min(...segundos)}–${Math.max(...segundos)} s`
  } else if (series.every((s) => s.tipoMedicion === "distancia")) {
    const metros = series.map((s) => s.metros)
    dosis = `${Math.min(...metros)}–${Math.max(...metros)} m`
  } else dosis = "Series mixtas"
  const carga = cargaDeEjercicio(ejercicio) ?? (cargaVariable ? "Carga variable" : null)
  return { dosis, carga, variable: cantidadVariable || cargaVariable }
}
