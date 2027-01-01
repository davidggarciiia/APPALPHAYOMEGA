import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { objetivoDeSerie } from "../sesion/modelo"
import { cargaDeEjercicio, dosisDeEjercicio } from "./modelo"

type PautaDeEjercicio = { dosis: string; carga: string | null; variable: boolean; nota?: string }

const textoDePauta = (texto: string) =>
  texto
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, "$1×")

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
  const variable = cantidadVariable || cargaVariable
  const { nombre, nota } = ejercicio
  if (!nota) return { dosis, carga, variable }
  // Algunas fichas guardan la línea original completa. Solo omitir una copia exacta
  // del nombre y la dosis visibles. Cualquier matiz o diferencia se conserva.
  const original = textoDePauta(nota)
  const repite = (cantidad: string) =>
    original === textoDePauta(`${nombre} ${cantidad}`) ||
    original === textoDePauta(`${nombre} · ${cantidad}`)
  if (repite(dosis)) return { dosis, carga, variable }
  if (series.length === 1 && !ejercicio.dosis && repite(`1×${dosis}`))
    return { dosis: `1×${dosis}`, carga, variable }
  return { dosis, carga, variable, nota }
}
