import type { DocumentoSesion } from "../documento-local"
import type { EdicionRegistro } from "../registro-modelo"

// Una app cerrada durante horas no debe inflar el último tramo del entrenamiento.
const MAXIMO_TRAMO_SEGUNDOS = 4 * 3600

/** Un tramo abierto continúa mientras el móvil está bloqueado o hay otra app delante. */
export function iniciarTramo(edicion: EdicionRegistro, instante: string): EdicionRegistro {
  if (edicion.tramoActivoDesde) return edicion
  return {
    ...edicion,
    inicio: edicion.inicio ?? instante,
    tiempoActivoSegundos: edicion.tiempoActivoSegundos ?? 0,
    tramoActivoDesde: instante,
  }
}

/** Se usa al abandonar la pantalla del entrenamiento, no al cambiar AppState. */
export function pausarTramo(edicion: EdicionRegistro, instante: string): EdicionRegistro {
  if (!edicion.tramoActivoDesde) return edicion
  const tramo = Math.max(
    0,
    Math.floor((Date.parse(instante) - Date.parse(edicion.tramoActivoDesde)) / 1000),
  )
  return {
    ...edicion,
    tiempoActivoSegundos:
      (edicion.tiempoActivoSegundos ?? 0) + Math.min(tramo, MAXIMO_TRAMO_SEGUNDOS),
    tramoActivoDesde: null,
  }
}

export function duracionDeSesion(
  edicion: EdicionRegistro,
  ahora: number,
): { segundos: number | null; legado: boolean } {
  if (edicion.tiempoActivoSegundos !== undefined) {
    const tramo = edicion.tramoActivoDesde
      ? Math.max(0, Math.floor((ahora - Date.parse(edicion.tramoActivoDesde)) / 1000))
      : 0
    return {
      segundos: edicion.tiempoActivoSegundos + Math.min(tramo, MAXIMO_TRAMO_SEGUNDOS),
      legado: false,
    }
  }
  return {
    segundos: edicion.inicio
      ? Math.max(0, Math.floor((ahora - Date.parse(edicion.inicio)) / 1000))
      : null,
    legado: edicion.inicio != null,
  }
}

type EstadoDescanso = Pick<
  DocumentoSesion,
  "descansoHasta" | "descansoTotal" | "descansoSerieId" | "descansoDesde"
>

export const SIN_DESCANSO = {
  descansoHasta: null,
  descansoTotal: null,
  descansoSerieId: null,
  descansoDesde: null,
} as const

/** Lo que se puede elegir de un toque cuando el plan no dice cuánto descansar. */
export const DESCANSOS_RAPIDOS = [60, 90, 120] as const
/** Pasado este tiempo ya no es un descanso entre series: la cuenta se retira sola. */
export const MAXIMO_DESCANSO_LIBRE = 10 * 60

/** Con duración cuenta hacia atrás; sin ella, cuenta lo que se lleva descansando. */
export function empezarDescanso(
  segundos: number | null,
  serieId: string | null,
  ahora: number,
): EstadoDescanso {
  if (segundos === null)
    return {
      ...SIN_DESCANSO,
      descansoDesde: new Date(ahora).toISOString(),
      descansoSerieId: serieId,
    }
  return {
    descansoHasta: new Date(ahora + segundos * 1000).toISOString(),
    descansoTotal: segundos,
    descansoSerieId: serieId,
    descansoDesde: null,
  }
}

/** Cuenta desde que acabó la serie, no desde que se elige: lo ya descansado vale. */
export function elegirDescanso(descanso: EstadoDescanso, segundos: number): EstadoDescanso {
  if (!descanso.descansoDesde) return SIN_DESCANSO
  return empezarDescanso(
    segundos,
    descanso.descansoSerieId ?? null,
    Date.parse(descanso.descansoDesde),
  )
}

export function segundosRestantes(hasta: string, ahora: number): number {
  return Math.max(0, Math.ceil((Date.parse(hasta) - ahora) / 1000))
}

/** Modifica la hora límite original, nunca el tiempo redondeado de la pantalla. */
export function ajustarDescanso(
  descanso: EstadoDescanso,
  delta: -15 | 15,
  ahora: number,
): EstadoDescanso {
  if (!descanso.descansoHasta) return SIN_DESCANSO
  const fin = Date.parse(descanso.descansoHasta)
  const nuevoFin = fin + delta * 1000
  if (fin <= ahora || nuevoFin <= ahora) return SIN_DESCANSO
  const restante = segundosRestantes(descanso.descansoHasta, ahora)
  return {
    descansoSerieId: descanso.descansoSerieId ?? null,
    descansoHasta: new Date(nuevoFin).toISOString(),
    descansoTotal: Math.max(restante, descanso.descansoTotal ?? 0) + delta,
    descansoDesde: null,
  }
}
