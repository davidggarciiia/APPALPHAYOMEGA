import type { EjercicioPrescrito } from "@alpha-omega/shared"

import { llevaPeso, modoDeRir } from "./campos-serie"
import type { ObjetivoDeSerie, SerieDeHistorial, SesionDeHistorial } from "./progreso-personal"
import {
  falta,
  limpio,
  POR_REPETICION,
  rangoDe,
  saltoDeCarga,
  TOPE,
  type Rango,
} from "./propuesta-carga"

type Historial = readonly SesionDeHistorial[]
type Estimacion = { valor: number; muestras: number }

export function descartada(s: SesionDeHistorial): boolean {
  return (
    !!s.especial || s.checkin?.molestia === "dolor" || s.series.length !== s.prescrito.series.length
  )
}

export function comparable(sesion: SesionDeHistorial, rangos: Rango[], conPeso: boolean): boolean {
  const { prescrito, series } = sesion
  if (descartada(sesion) || series.length !== rangos.length || llevaPeso(prescrito) !== conPeso)
    return false
  return series.every((s, i) => {
    const antes = rangoDe(prescrito, prescrito.series[i]!)
    const ahora = rangos[i]!
    return (
      s.numero === i + 1 &&
      antes !== null &&
      antes.min === ahora.min &&
      antes.max === ahora.max &&
      antes.rirMin === ahora.rirMin &&
      antes.rirMax === ahora.rirMax
    )
  })
}

function mediana(valores: number[]): number {
  valores.sort((a, b) => a - b)
  const mitad = Math.floor(valores.length / 2)
  return (valores[mitad]! + valores[Math.floor((valores.length - 1) / 2)]!) / 2
}

function capacidad(s: SerieDeHistorial, r: Rango): number {
  if (s.rir === null) return s.reps
  const objetivo = Math.max(r.rirMin, Math.min(s.rir, r.rirMax))
  return s.reps + 0.5 * Math.max(-2, Math.min(2, s.rir - objetivo))
}

function capacidades(historial: Historial, i: number, peso: number | null, rango: Rango): number[] {
  return historial.flatMap(({ series }) => {
    const s = series[i]!
    return s.pesoKg === peso ? [capacidad(s, rango)] : []
  })
}

/** La primera serie aún no arrastra el cansancio de las siguientes. */
export function caidaInicial(historial: Historial, peso: number, rango: Rango): Estimacion | null {
  const primera = historial.at(-1)?.series[0]
  if (primera?.pesoKg !== peso) return null
  const previas = capacidades(historial.slice(0, -1), 0, peso, rango)
  if (!previas.length) return null
  const actual = capacidad(primera, rango)
  const valor = Math.max(previas.at(-1)!, mediana(previas)) - actual
  // Por encima del mínimo, medio punto puede ser solo un error al estimar la reserva.
  if (valor <= 0 || (valor < 1 && actual > rango.min)) return null
  return { valor, muestras: previas.length + 1 }
}

export function capacidadEn(
  historial: Historial,
  i: number,
  peso: number | null,
  rango: Rango,
): (Estimacion & { contradictoria: boolean }) | null {
  const valores = capacidades(historial, i, peso, rango)
  if (valores.length < 2) return null
  const contradictoria = Math.abs(valores.at(-1)! - valores.at(-2)!) > 3
  return { valor: Math.floor(mediana(valores)), muestras: valores.length, contradictoria }
}

export function perdidaEn(historial: Historial, i: number, rangos: Rango[]): Estimacion | null {
  const anterior = rangos[i - 1]
  const actual = rangos[i]!
  if (!anterior || anterior.min !== actual.min || anterior.max !== actual.max) return null
  // La pérdida se puede trasladar a otro peso, pero se mide sin cambiarlo entre series.
  const perdidas = historial.flatMap(({ series }) => {
    const a = series[i - 1]!
    const b = series[i]!
    return a.pesoKg === b.pesoKg ? [capacidad(a, anterior) - capacidad(b, actual)] : []
  })
  const muestras = perdidas.length
  if (muestras < 2 || (muestras === 2 && Math.abs(perdidas[0]! - perdidas[1]!) > 1)) return null
  const valor = mediana(perdidas)
  if (perdidas.filter((p) => Math.abs(p - valor) <= 1).length * 3 < muestras * 2) return null
  return { valor, muestras }
}

export function pesosConseguidos(
  historial: Historial,
  rangos: Rango[],
): { mayor: number | null; ultimo: number | null } {
  let mayor = 0
  let ultimo = 0
  for (const { series } of historial) {
    ultimo = 0
    for (const s of series) {
      const rango = rangos[s.numero - 1] ?? rangos.at(-1)!
      if (s.reps >= rango.min) ultimo = Math.max(ultimo, s.pesoKg ?? 0)
    }
    mayor = Math.max(mayor, ultimo)
  }
  return { mayor: mayor || null, ultimo: ultimo || null }
}

// Con discos distintos pueden existir varios puntos de partida para el mismo salto.
export function limiteDeCarga(
  ejercicio: EjercicioPrescrito,
  historial: Historial,
  mayor: number,
): number {
  const maximo = mayor * (1 + TOPE)
  let limite = mayor
  for (const { series } of historial) {
    for (const { pesoKg } of series) {
      if (pesoKg === null) continue
      const salto = saltoDeCarga(ejercicio, pesoKg)
      const pasos = salto ? Math.floor((maximo - pesoKg) / salto + 1e-9) : 0
      const candidato = limpio(pesoKg + pasos * (salto ?? 0))
      if (candidato <= maximo + 1e-9) limite = Math.max(limite, candidato)
    }
  }
  return limite
}

function reserva(sesion: SesionDeHistorial, i: number, r: Rango): number | null {
  const modo = modoDeRir(sesion.prescrito)
  if (modo === "desactivado") return r.rirMin
  return (
    sesion.series[i]!.rir ?? (modo === "alFinalizarEjercicio" ? sesion.series.at(-1)!.rir : null)
  )
}

/** En caso de empate, prioriza la última serie que aún tenga recorrido. */
export function serieConMargen(
  historial: Historial,
  objetivos: ObjetivoDeSerie[],
  rangos: Rango[],
): Estimacion | null {
  const recientes = historial.slice(-2)
  if (recientes.length < 2) return null
  let elegida: Estimacion | null = null
  let mejor = -1
  for (const [i, objetivo] of objetivos.entries()) {
    const r = rangos[i]!
    const margenes = recientes.map((sesion) => {
      const s = sesion.series[i]!
      if (s.pesoKg !== objetivo.pesoKg || s.reps < r.min) return -1
      return (reserva(sesion, i, r) ?? -1) - r.rirMin
    })
    const margen = Math.min(...margenes)
    // Si la capacidad ya ha añadido repeticiones, no se suman otras.
    if (margen < 0 || objetivo.reps > recientes[1]!.series[i]!.reps) return null
    if (margen >= mejor && objetivo.reps < r.max) {
      elegida = { valor: i, muestras: recientes.length }
      mejor = margen
    }
  }
  return elegida
}

export function corta(s: SerieDeHistorial, r: Rango): boolean {
  return s.reps < r.min && falta(s, r) > 0
}

export function dificultadEn(
  historial: Historial,
  i: number,
  r: Rango,
): { peso: number; repetida: boolean } | null {
  const ultima = historial.at(-1)!.series[i]!
  const previa = historial.at(-2)?.series[i]
  const peso = ultima.pesoKg
  if (!previa || !previa.pesoKg || !peso || !corta(ultima, r)) return null
  if (previa.pesoKg === peso) return corta(previa, r) ? { peso, repetida: true } : null
  // Solo proyectamos hacia un peso mayor, y solo para confirmar un déficit observado.
  const incremento = (peso - previa.pesoKg) / previa.pesoKg
  if (incremento <= 0 || incremento > 0.15) return null
  return falta(previa, r) + incremento / POR_REPETICION >= 1 ? { peso, repetida: false } : null
}

/** El intento anterior con estos kilos puede no ser el entrenamiento anterior. */
export function intentoFallido(
  historial: Historial,
  peso: number | null,
  rangos: Rango[],
): SerieDeHistorial | null {
  for (let i = historial.length - 2; i >= 0; i--) {
    const intento = historial[i]!.series.filter((s) => s.pesoKg === peso)
    if (intento.length) return intento.find((s) => s.reps < rangos[s.numero - 1]!.min) ?? null
  }
  return null
}

function alTope(sesion: SesionDeHistorial, peso: number, rangos: Rango[], extra = 0): boolean {
  return sesion.series.every((s, i) => {
    const r = rangos[i]!
    return s.pesoKg === peso && s.reps >= r.max && (reserva(sesion, i, r) ?? -1) >= r.rirMin + extra
  })
}

function dosTopes(historial: Historial, peso: number, rangos: Rango[]): boolean {
  return historial.length >= 2 && historial.slice(-2).every((s) => alTope(s, peso, rangos))
}

export function falloPendiente(
  historial: Historial,
  desde: number,
  propuesto: number,
  rangos: Rango[],
): SerieDeHistorial | null {
  const fallo = intentoFallido(historial, propuesto, rangos)
  if (!fallo || dosTopes(historial, desde, rangos) || alTope(historial.at(-1)!, desde, rangos, 1))
    return null
  return fallo
}

export function saltoGrande(
  ejercicio: EjercicioPrescrito,
  historial: Historial,
  peso: number,
  rangos: Rango[],
): number | null {
  const salto = saltoDeCarga(ejercicio, peso)
  if (!salto || salto <= peso * TOPE || !dosTopes(historial, peso, rangos)) return null
  // Redondear la pérdida hacia arriba protege el mínimo de cada serie.
  const caida = Math.ceil(salto / (peso * POR_REPETICION))
  return rangos.every((r) => r.max - r.min >= caida) ? limpio(peso + salto) : null
}
