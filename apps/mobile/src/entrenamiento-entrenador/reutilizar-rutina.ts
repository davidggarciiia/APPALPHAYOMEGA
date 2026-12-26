import type { PatronRutina, SesionEnRutina } from "@alpha-omega/shared"
import type { SesionEditable } from "./editor-modelo"

const SUFIJO = " (copia)"
export function nombreDeCopia(nombre: string): string {
  const base = nombre
    .trim()
    .slice(0, 120 - SUFIJO.length)
    .trimEnd()
  return base ? base + SUFIJO : ""
}

/** Conserva las referencias del catálogo. La programación y sus series pertenecen a la copia. */
export function copiarSesion<T extends SesionEnRutina | SesionEditable>(
  sesion: T,
  nuevoId: () => string,
): T {
  return {
    ...sesion,
    id: nuevoId(),
    ...(sesion.circuito && { circuito: { ...sesion.circuito } }),
    ...(sesion.partes && { partes: { ...sesion.partes } }),
    ejercicios: sesion.ejercicios.map((e) => ({
      ...e,
      id: nuevoId(),
      ...(e.alternativas && { alternativas: [...e.alternativas] }),
      ...(e.rir && { rir: { ...e.rir } }),
      series: e.series.map((s) => ({ ...s, id: nuevoId() })),
    })),
  }
}

export function copiarPatron(patron: PatronRutina, nuevoId: () => string): PatronRutina {
  return { sesiones: patron.sesiones.map((s) => copiarSesion(s, nuevoId)) }
}

type PorDia = readonly { diaSemana: number }[]
function reparto(sesiones: PorDia): number[] {
  return Array.from({ length: 7 }, (_, i) => sesiones.filter((s) => s.diaSemana === i + 1).length)
}

/** Cuando los siete días están ocupados se permiten dos sesiones el mismo día. */
export function diaParaCopia(sesiones: PorDia, desde: number): number {
  const dias = reparto(sesiones)
  const minimo = Math.min(...dias)
  for (let i = 0; i < 7; i++) {
    const indice = (desde + i) % 7
    if (dias[indice] === minimo) return indice + 1
  }
  return 1
}

export function resumenRutina(patron: PatronRutina): {
  sesiones: number
  ejercicios: number
  series: number
  porDia: number[]
} {
  const ejercicios = patron.sesiones.flatMap((s) => s.ejercicios)
  return {
    sesiones: patron.sesiones.length,
    ejercicios: ejercicios.length,
    series: ejercicios.reduce((total, e) => total + e.series.length, 0),
    porDia: reparto(patron.sesiones),
  }
}
