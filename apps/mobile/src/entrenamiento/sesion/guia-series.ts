import type {
  Anterior,
  EjercicioPrescrito,
  SeriePrescrita,
  ValoresEjecutados,
} from "@alpha-omega/shared"
import { serieDeRirFinal } from "../registro-modelo"
import { cargaSugeridaDeFase } from "../plan/ajustes-fase"
import {
  cargaDePartida,
  cantidadObjetivo,
  decimal,
  llevaPeso,
  type SerieReal,
} from "./campos-serie"
import { objetivoDeSerie } from "./modelo"
import type { PropuestaDeRegistro } from "../apoyo-registro"
import type { ObjetivoDeSerie } from "./progreso-personal"
import { ajusteEntreSeries, type Propuesta } from "./propuesta-carga"

export const ETIQUETAS = {
  repeticiones: { nombre: "Repeticiones", unidad: "rep" },
  tiempo: { nombre: "Tiempo", unidad: "s" },
  distancia: { nombre: "Distancia", unidad: "m" },
} as const

export type ValoresDeSerie = { peso: string; valor: string }
type Referencia = { tipo: "hoy" | "anterior"; origen: string; valores: ValoresDeSerie }
export type SerieGuiada = {
  numero: number
  prescrita: SeriePrescrita
  real: SerieReal
  paraRirFinal: SerieReal | undefined
  objetivo: string
  objetivoDeHoy?: ObjetivoDeSerie
  ajuste: Propuesta | null
  conPeso: boolean
  valores: ValoresDeSerie
  sugerencia: number | null
  referencias: Referencia[]
  cargaDeFase: number | null
}

export function marcaDeSerie(
  tipo: SeriePrescrita["tipoMedicion"],
  valores: ValoresDeSerie,
  rir?: number | null,
): string {
  const peso = valores.peso ? valores.peso + " kg × " : ""
  const sufijo = tipo === "repeticiones" && peso ? "" : " " + ETIQUETAS[tipo].unidad
  const esfuerzo = rir == null ? "" : " · RIR " + (rir === 5 ? "5+" : rir)
  return peso + valores.valor + sufijo + esfuerzo
}

function valoresAnteriores(previos: ValoresEjecutados, conPeso: boolean): ValoresDeSerie | null {
  const cantidad =
    previos.tipoMedicion === "repeticiones"
      ? previos.repeticiones
      : previos.tipoMedicion === "distancia"
        ? previos.metros
        : previos.segundos
  if (cantidad == null || conPeso !== (previos.pesoKg != null)) return null
  return { valor: String(cantidad), peso: previos.pesoKg == null ? "" : decimal(previos.pesoKg) }
}

/** Las copias anteriores no llevan un cursor de serie. Solo se recupera una posición
 * inequívoca del ejercicio que corresponde. Si hay varias se mantiene el orden pautado. */
export function serieParaReanudar(
  ejercicio: EjercicioPrescrito,
  series: readonly SerieReal[],
): string | undefined {
  const propias = new Map(ejercicio.series.map((s) => [s.id, s]))
  let distinta: string | undefined
  let conDatos: string | undefined
  let cantidad = 0
  for (const real of series) {
    if (real.hecha || real.omitida) continue
    const pauta = propias.get(real.serieId)
    if (!pauta) continue
    const peso = real.peso.trim()
    const medida = real.valor.trim()
    if (!peso && !medida && real.rir == null) continue
    conDatos = real.serieId
    cantidad++
    // Algunos borradores ya traen las dosis propuestas en todas las posiciones.
    if (
      real.rir != null ||
      (peso && Number(peso.replace(",", ".")) !== pauta.pesoKg) ||
      (medida && Number(medida) !== cantidadObjetivo(pauta))
    ) {
      if (distinta) return undefined
      distinta = real.serieId
    }
  }
  return distinta ?? (cantidad === 1 ? conDatos : undefined)
}

/** Solo se hereda un cambio de la persona. Cumplir una serie deja intacta la siguiente. */
export function pesosPorSerie(
  ejercicio: EjercicioPrescrito,
  registros: ReadonlyMap<string, SerieReal>,
  propuesta?: PropuestaDeRegistro,
  descartada = false,
): Map<string, number> {
  const pesos = new Map<string, number>()
  if (!propuesta || !("series" in propuesta) || propuesta.pesoKg !== null) return pesos
  let propio: number | null = null
  for (const [i, pauta] of ejercicio.series.entries()) {
    const real = registros.get(pauta.id)
    if (!real || real.omitida) continue
    const objetivo = propuesta.series[i]?.pesoKg
    if (objetivo == null || pauta.pesoKg !== null) continue
    const peso = descartada ? propuesta.desdeKg : objetivo
    if (peso === null) continue
    pesos.set(pauta.id, propio ?? peso)
    if (real.peso.trim()) {
      const escrito = Number(real.peso.replace(",", "."))
      if (Number.isFinite(escrito)) propio = escrito === peso ? null : escrito
    }
  }
  return pesos
}

/** La selección se resuelve en la instancia prescrita, nunca por nombre ni por posición global. */
export function serieGuiada(
  ejercicio: EjercicioPrescrito,
  series: readonly SerieReal[] | ReadonlyMap<string, SerieReal>,
  elegida: string | null,
  anterior?: Anterior,
  factorCarga?: number,
  propuesta?: PropuestaDeRegistro,
  descartada = false,
): SerieGuiada | null {
  const registros = "get" in series ? series : new Map(series.map((s) => [s.serieId, s]))
  const primero = ejercicio.series.find((s) => {
    const real = registros.get(s.id)
    return !real?.hecha && !real?.omitida
  })
  const prescrita =
    ejercicio.series.find((s) => s.id === elegida) ?? primero ?? ejercicio.series.at(-1)
  if (!prescrita) return null
  const real = registros.get(prescrita.id)
  if (!real) return null
  const numero = ejercicio.series.indexOf(prescrita) + 1
  const conPeso = llevaPeso(ejercicio)
  const tipo = prescrita.tipoMedicion
  const objetivo =
    (conPeso && prescrita.pesoKg != null ? decimal(prescrita.pesoKg) + " kg × " : "") +
    objetivoDeSerie(prescrita) +
    (tipo === "repeticiones" && (!conPeso || prescrita.pesoKg == null) ? " rep" : "")
  const ultima = anterior?.ejercicioId === ejercicio.ejercicioId ? anterior : undefined
  const cargaDeFase = cargaSugeridaDeFase(ejercicio, factorCarga, ultima?.valores, tipo)
  const objetivoDeHoy =
    propuesta && "series" in propuesta ? propuesta.series[numero - 1] : undefined
  const ajuste =
    !real.hecha && !real.omitida ? ajusteEntreSeries(ejercicio, registros, numero) : null
  const porSerie = pesosPorSerie(ejercicio, registros, propuesta, descartada)
  const sugerencia = conPeso
    ? (porSerie.get(prescrita.id) ??
      cargaDePartida(ejercicio, registros, prescrita.id, cargaDeFase, ultima, propuesta?.pesoKg))
    : null
  const valores = {
    peso: conPeso ? real.peso || (sugerencia == null ? "" : decimal(sugerencia)) : "",
    valor: real.valor || String(cantidadObjetivo(prescrita)),
  }
  const referencias: Referencia[] = []
  // Solo se puede repetir una serie hecha, en la misma unidad y con la misma clase de carga.
  const previa = ultima?.series?.find((s) => s.numero === numero)?.valores
  if (previa?.tipoMedicion === tipo) {
    const v = valoresAnteriores(previa, conPeso)
    if (v) referencias.push({ tipo: "anterior", origen: "Última vez", valores: v })
  }
  for (let i = numero - 2; i >= 0; i--) {
    const origen = ejercicio.series[i]!
    const hecha = registros.get(origen.id)
    if (
      origen.tipoMedicion !== tipo ||
      !hecha?.hecha ||
      hecha.omitida ||
      !hecha.valor ||
      (conPeso && !hecha.peso)
    )
      continue
    referencias.push({
      tipo: "hoy",
      origen: "Serie " + (i + 1) + " de hoy",
      valores: { valor: hecha.valor, peso: conPeso ? hecha.peso : "" },
    })
    break
  }
  return {
    numero,
    prescrita,
    real,
    paraRirFinal: serieDeRirFinal(ejercicio, registros),
    objetivo,
    objetivoDeHoy,
    ajuste,
    conPeso,
    valores,
    sugerencia,
    referencias,
    cargaDeFase,
  }
}

/** Tras finalizar un ejercicio se propone otro pendiente. El cambio siempre se confirma. */
export function proximoEjercicio(
  orden: EjercicioPrescrito[],
  indice: number,
  series: readonly SerieReal[],
): EjercicioPrescrito | undefined {
  const pendientes = new Set(series.filter((s) => !s.hecha && !s.omitida).map((s) => s.serieId))
  return [...orden.slice(indice + 1), ...orden.slice(0, indice)].find((e) =>
    e.series.some((s) => pendientes.has(s.id)),
  )
}

/** Con poca altura, la portada y las cifras comparten fila solo si caben ambos controles. */
export function registroEnDosColumnas({
  width,
  height,
  fontScale = 1,
}: {
  width: number
  height: number
  fontScale?: number
}): boolean {
  return width >= 640 && height < 525 && fontScale <= 1.2
}
