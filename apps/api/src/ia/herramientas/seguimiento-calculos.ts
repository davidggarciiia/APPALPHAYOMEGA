import type { DiaDeSeguimiento, SerieEvolucion } from "@alpha-omega/shared"

import { lunesDeSemana, sumarDias } from "../../agenda/fechas.js"
import { igualar, media, sinVacios, unDecimal } from "./ayuda-seguimiento.js"
import { numero } from "./texto-entreno.js"

/** Resúmenes del registro diario: medias que digan algo, no una lista de números. */

type Apunte = { fecha: string; valor: number }

const apuntes = (
  dias: DiaDeSeguimiento[],
  leer: (dia: DiaDeSeguimiento) => number | null,
): Apunte[] =>
  dias.flatMap((dia) => {
    const valor = leer(dia)
    return valor === null ? [] : [{ fecha: dia.fecha, valor }]
  })

const mediaEntre = (lista: Apunte[], desde: string, hasta: string): number | null =>
  media(lista.filter((a) => a.fecha >= desde && a.fecha <= hasta).map((a) => a.valor))

const signo = (valor: number): string => `${valor > 0 ? "+" : ""}${numero(unDecimal(valor))}`

// ─── Peso ───

export type Peso = Apunte & { delCliente: boolean }

/** El peso llega de tres sitios: registro diario, medidas sueltas y valoraciones. */
export const esPeso = ({ clave, nombre, unidad }: SerieEvolucion): boolean =>
  /^(c|h:medida|h:dia):/.test(clave) &&
  unidad === "kg" &&
  /^peso( corporal| en ayunas)?$/.test(igualar(nombre))

/** Todos por fecha, uno por día y autor. El mismo día, el del equipo queda como el último. */
export function pesosDe(series: SerieEvolucion[]): Peso[] {
  const pesos = new Map<string, Peso>()
  for (const { origen, puntos } of series.filter(esPeso))
    for (const { fecha, valor } of puntos) {
      const delCliente = origen === "autorregistro"
      pesos.set(`${fecha} ${delCliente ? 0 : 1}`, { fecha, valor, delCliente })
    }
  return [...pesos].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, peso]) => peso)
}

export const quienPeso = ({ delCliente }: Peso): string =>
  delCliente ? "apuntado por el cliente" : "tomado por el equipo"

/** Kilos entre dos pesos y si son demasiados para el tiempo que ha pasado. */
export function saltoDePeso(a: Apunte, b: Apunte): { kg: number; cerca: boolean; raro: boolean } {
  const kg = unDecimal(Math.abs(a.valor - b.valor))
  const cerca = Math.abs(Date.parse(a.fecha) - Date.parse(b.fecha)) <= 21 * 86_400_000
  return { kg, cerca, raro: kg >= (cerca ? 3 : 5) }
}

/**
 * Un solo relato del peso: el último de todos, su cambio frente a los de su misma procedencia y,
 * si la otra no cuadra, un aviso. El de un día suelto engaña: se comparan medias de siete días.
 */
export function resumirPeso(
  todos: Peso[],
  desde: string,
  hoy: string,
): Record<string, unknown> | undefined {
  const ultimo = todos.at(-1)
  if (!ultimo) return undefined
  const comparables = todos.filter((peso) => peso.delCliente === ultimo.delCliente)
  const primero = comparables[0]!
  const otro = todos.filter((peso) => peso.delCliente !== ultimo.delCliente).at(-1)
  const salto = otro && saltoDePeso(ultimo, otro)
  const toma = (peso: Peso) => `${numero(peso.valor)} kg el ${peso.fecha}, ${quienPeso(peso)}`
  const pesos = todos.filter((peso) => peso.delCliente && peso.fecha >= desde)
  const estaSemana = mediaEntre(pesos, sumarDias(hoy, -6), hoy)
  const anterior = mediaEntre(pesos, sumarDias(hoy, -13), sumarDias(hoy, -7))
  const semanas = [...new Set(pesos.map(({ fecha }) => lunesDeSemana(fecha)))]
  return sinVacios({
    ultimo: toma(ultimo),
    cambio_desde_el_primero:
      comparables.length > 1
        ? `${signo(ultimo.valor - primero.valor)} kg frente a ${toma(primero)}`
        : null,
    ultimo_de_la_otra_fuente: otro && toma(otro),
    no_cuadran:
      salto?.cerca && salto.raro
        ? `Hay ${numero(salto.kg)} kg entre lo que apunta el cliente y lo que toma el equipo en fechas cercanas: pregunta cuál vale antes de usarlo.`
        : null,
    media_ultimos_7_dias_kg: estaSemana === null ? null : unDecimal(estaSemana),
    media_7_dias_anteriores_kg: anterior === null ? null : unDecimal(anterior),
    cambio_semanal:
      estaSemana === null || anterior === null ? null : `${signo(estaSemana - anterior)} kg`,
    media_por_semana: semanas.map((lunes) => {
      const suyos = pesos.filter(({ fecha }) => lunesDeSemana(fecha) === lunes)
      const veces = suyos.length === 1 ? "1 día" : `${suyos.length} días`
      return `semana del ${lunes}: ${numero(unDecimal(media(suyos.map((p) => p.valor))!))} kg (${veces})`
    }),
  })
}

// ─── Hábitos y medidas ───

export const horas = (minutos: number): string => {
  const total = Math.round(minutos)
  return `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, "0")} min`
}

/** Media del periodo y de la última semana, con cuántos días hay detrás. */
export function resumirHabito(
  dias: DiaDeSeguimiento[],
  leer: (dia: DiaDeSeguimiento) => number | null,
  escribir: (valor: number) => string,
  hoy: string,
): Record<string, unknown> | undefined {
  const lista = apuntes(dias, leer)
  const total = media(lista.map((a) => a.valor))
  if (total === null) return undefined
  const reciente = mediaEntre(lista, sumarDias(hoy, -6), hoy)
  return sinVacios({
    media: escribir(total),
    media_ultimos_7_dias: reciente === null ? null : escribir(reciente),
    dias_apuntados: lista.length,
  })
}

/** Primera y última toma de cada serie comparable: lo que se mira en una revisión. */
export function resumirSerie({
  nombre,
  unidad,
  metodo,
  origen,
  puntos,
}: SerieEvolucion): Record<string, unknown> {
  const primero = puntos[0]!
  const ultimo = puntos.at(-1)!
  const unidades = unidad === "indice" ? "" : ` ${unidad}`
  const toma = (punto: typeof primero) => `${numero(punto.valor)}${unidades} el ${punto.fecha}`
  return sinVacios({
    que: nombre,
    metodo,
    ultima: toma(ultimo),
    primera: puntos.length > 1 ? toma(primero) : null,
    cambio: puntos.length > 1 ? `${signo(ultimo.valor - primero.valor)}${unidades}` : null,
    tomas: puntos.length,
    origen:
      origen === "valoracion"
        ? "valoración del entrenador"
        : origen === "autorregistro"
          ? "apuntada por el cliente"
          : "apuntada por su equipo",
  })
}
