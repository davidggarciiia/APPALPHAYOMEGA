import type { DiaDeSeguimiento, SerieEvolucion } from "@alpha-omega/shared"

import { lunesDeSemana, sumarDias } from "../../agenda/fechas.js"
import { media, sinVacios, unDecimal } from "./ayuda-seguimiento.js"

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

const signo = (valor: number): string => `${valor > 0 ? "+" : ""}${unDecimal(valor)}`

/** El peso de un día suelto engaña; se comparan medias de siete días. */
export function resumirPeso(
  dias: DiaDeSeguimiento[],
  hoy: string,
): Record<string, unknown> | undefined {
  const pesos = apuntes(dias, (dia) => dia.pesoKg)
  const ultimo = pesos.at(-1)
  if (!ultimo) return undefined
  const estaSemana = mediaEntre(pesos, sumarDias(hoy, -6), hoy)
  const anterior = mediaEntre(pesos, sumarDias(hoy, -13), sumarDias(hoy, -7))
  const semanas = [...new Set(pesos.map(({ fecha }) => lunesDeSemana(fecha)))]
  return sinVacios({
    ultimo: `${ultimo.valor} kg el ${ultimo.fecha}`,
    media_ultimos_7_dias_kg: estaSemana === null ? null : unDecimal(estaSemana),
    media_7_dias_anteriores_kg: anterior === null ? null : unDecimal(anterior),
    cambio_semanal:
      estaSemana === null || anterior === null ? null : `${signo(estaSemana - anterior)} kg`,
    media_por_semana: semanas.map((lunes) => {
      const suyos = pesos.filter(({ fecha }) => lunesDeSemana(fecha) === lunes)
      const veces = suyos.length === 1 ? "1 día" : `${suyos.length} días`
      return `semana del ${lunes}: ${unDecimal(media(suyos.map((p) => p.valor))!)} kg (${veces})`
    }),
  })
}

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
  const toma = (punto: typeof primero) => `${punto.valor}${unidades} el ${punto.fecha}`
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
