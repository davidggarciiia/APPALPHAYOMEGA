import type { AjustesDeFase, Checkin, EjercicioPrescrito } from "@alpha-omega/shared"

import { llevaPeso } from "./campos-serie"
import {
  kilos,
  limpio,
  lista,
  proponerCarga,
  rangoDe,
  saltoDeCarga,
  SEMANAS_PARADO,
  TOPE,
  type Propuesta,
  type Rango,
} from "./propuesta-carga"
import {
  caidaInicial,
  capacidadEn,
  comparable,
  corta,
  descartada,
  dificultadEn,
  falloPendiente,
  intentoFallido,
  limiteDeCarga,
  perdidaEn,
  pesosConseguidos,
  saltoGrande,
  serieConMargen,
} from "./senales-progreso"

export const MAX_SESIONES = 6

export type SerieDeHistorial = {
  numero: number
  pesoKg: number | null
  reps: number
  rir: number | null
}
export type SesionDeHistorial = {
  /** Día de calendario AAAA-MM-DD. */
  fecha: string
  series: SerieDeHistorial[]
  /** Cómo estaba prescrito ese día. Puede diferir de lo de hoy. */
  prescrito: EjercicioPrescrito
  /** Descarga o fase con porcentaje: no cuenta como rendimiento normal. */
  especial?: boolean
  checkin?: Checkin | null
}
export type ObjetivoDeSerie = { numero: number; pesoKg: number | null; reps: number }
export type PropuestaPersonal = Propuesta & {
  /** Un objetivo por serie prescrita hoy. */
  series: ObjetivoDeSerie[]
  /** De dónde sale: la regla general o el historial propio. */
  base: "general" | "personal"
}
export type EntradaPersonal = {
  ejercicio: EjercicioPrescrito
  /** De más antigua a más reciente, solo de este ejercicio y esta persona. */
  historial: readonly SesionDeHistorial[]
  hoy: string
  ajustes?: AjustesDeFase
  checkin?: Checkin | null
}

const acotar = (reps: number, r: Rango): number =>
  Math.max(r.min, Math.min(r.max, Math.floor(reps)))

function titular(series: ObjetivoDeSerie[]): string {
  const peso = series[0]!.pesoKg
  if (peso === null) return `Hoy, ${lista(series.map((s) => s.reps))} repeticiones`
  const cambio = series.findIndex((s) => s.pesoKg !== peso)
  if (cambio < 0) return `Hoy, ${kilos(peso)}`
  if (cambio === series.length - 1)
    return `Hoy, ${kilos(peso)} y la última con ${kilos(series[cambio]!.pesoKg!)}`
  const pesos = series.filter((s, i) => s.pesoKg !== series[i - 1]?.pesoKg)
  return `Hoy, ${pesos.map((s) => kilos(s.pesoKg!)).join(" y después ")}`
}

function propuesta(
  base: PropuestaPersonal["base"],
  tipo: Propuesta["tipo"],
  desdeKg: number | null,
  series: ObjetivoDeSerie[],
  motivo: string,
): PropuestaPersonal {
  const primero = series[0]!.pesoKg
  const pesoKg = series.every((s) => s.pesoKg === primero) ? primero : null
  return { base, tipo, desdeKg, pesoKg, series, titulo: titular(series), motivo }
}

function generalConSeries(
  general: Propuesta,
  ultima: SesionDeHistorial,
  rangos: Rango[],
  pausa: string | null,
  limite: number | null,
): PropuestaPersonal {
  const { desdeKg } = general
  const frenar = pausa !== null && general.tipo === "sube"
  const series = rangos.map((r, i) => {
    const hecha = ultima.series.find((s) => s.numero === i + 1)
    const peso = (frenar ? null : general.pesoKg) ?? hecha?.pesoKg ?? desdeKg
    const pesoKg = peso !== null && limite !== null ? Math.min(peso, limite) : peso
    const marca = i === 0 ? ultima.series.find((s) => s.pesoKg === pesoKg) : hecha
    const reps = pausa || marca?.pesoKg !== pesoKg ? r.min : acotar(marca.reps, r)
    return { numero: i + 1, pesoKg, reps }
  })
  const tipo = frenar ? "igual" : general.tipo
  const fueraDeRango =
    (tipo === "sube" && general.pesoKg === null) ||
    general.motivo.includes("Haz antes") ||
    (general.motivo.includes("en todas las series") && rangos.some((r) => r.max !== rangos[0]!.max))
  const motivo = fueraDeRango
    ? `La última vez hiciste ${lista(ultima.series.map((s) => s.reps))}. Respeta el máximo de cada serie.`
    : general.motivo
  return propuesta("general", tipo, desdeKg, series, frenar ? pausa! : motivo)
}

function personalizar(
  ejercicio: EjercicioPrescrito,
  utiles: SesionDeHistorial[],
  rangos: Rango[],
  general: Propuesta,
  referencia: number | null,
  pausa: string | null,
): PropuestaPersonal {
  const ultima = utiles.at(-1)!.series
  const { desdeKg } = general
  const fallo = intentoFallido(utiles, desdeKg, rangos)
  const capacidades = rangos.map((r, i) => capacidadEn(utiles, i, referencia, r))
  const inestable = capacidades.some((c) => c?.contradictoria)
  const extra =
    !pausa && general.tipo === "igual" && desdeKg !== null
      ? saltoGrande(ejercicio, utiles, desdeKg, rangos)
      : null
  const destino = extra ?? general.pesoKg
  const subir = general.tipo === "sube" || extra !== null
  const pendiente =
    subir && desdeKg !== null && destino !== null
      ? falloPendiente(utiles, desdeKg, destino, rangos)
      : null
  const contradiccion = (fallo !== null && referencia === desdeKg) || inestable || !!pendiente
  if (!pausa && !contradiccion && subir) {
    const series = rangos.map((r, i) => ({
      numero: i + 1,
      pesoKg: destino ?? desdeKg,
      reps: destino === null ? r.max : r.min,
    }))
    let motivo = general.motivo
    if (destino === null)
      motivo = `La última vez hiciste ${lista(ultima.map((s) => s.reps))}. Has llegado al máximo en todas las series.`
    if (extra !== null)
      motivo = `Con ${kilos(desdeKg!)} has llegado al máximo con margen dos veces seguidas. Prueba con ${kilos(extra)} desde el mínimo.`
    return propuesta("personal", "sube", desdeKg, series, motivo)
  }

  let peso = referencia
  let motivo = pausa
  if (pendiente && destino !== null)
    motivo ??= `Con ${kilos(destino)} te quedaste en ${pendiente.reps}. Repite el máximo con ${kilos(desdeKg!)} o termina con una repetición más en reserva.`
  const bajar = general.tipo === "baja" && desdeKg !== null && ultima[0]!.pesoKg === desdeKg
  const caida = bajar && caidaInicial(utiles, desdeKg, rangos[0]!)
  const bajarDesde = caida
    ? 0
    : bajar && !corta(ultima[0]!, rangos[0]!)
      ? ultima.findIndex((s, i) => corta(s, rangos[i]!))
      : -1
  let ajuste = false
  const series: ObjetivoDeSerie[] = []
  for (const [i, r] of rangos.entries()) {
    const hecha = ultima[i]!
    if (i === bajarDesde && general.pesoKg !== null && peso !== null && general.pesoKg <= peso) {
      peso = general.pesoKg
      ajuste = true
      motivo ??=
        i === 0
          ? `La primera serie con ${kilos(desdeKg!)} te ha costado más de lo habitual. Prueba con ${kilos(peso)} desde el principio.`
          : `Con ${kilos(desdeKg!)} llegaste al mínimo en la primera serie. Prueba con ${kilos(peso)} a partir de la serie ${i + 1}.`
    }
    const dificultad = dificultadEn(utiles, i, r)
    const corto = dificultad?.peso ?? null
    const salto = corto === null ? null : saltoDeCarga(ejercicio, corto)
    // Una bajada se arrastra hasta el final, aunque luego hubiera una serie mejor.
    if (peso !== null && corto !== null && salto !== null && corto <= peso && corto > salto) {
      peso = limpio(corto - salto)
      ajuste = true
      motivo ??= dificultad?.repetida
        ? `Con ${kilos(corto)} te has quedado dos veces por debajo de ${r.min} en la serie ${i + 1}. Prueba con ${kilos(peso)}.`
        : `Al pasar a ${kilos(corto)} te quedaste en ${hecha.reps} en la serie ${i + 1}. Prueba con ${kilos(peso)} para llegar a ${r.min}.`
    }
    // Conserva una bajada anterior mientras no se alcance el tope con el peso menor.
    const previa = series[i - 1]
    const yaBajo = i > 0 && hecha.pesoKg! < ultima[i - 1]!.pesoKg! && hecha.reps < r.max
    if (peso !== null && hecha.pesoKg !== null && (pausa || ajuste || yaBajo)) {
      if (!pausa && !ajuste && hecha.pesoKg < peso)
        motivo ??= `En la serie ${i + 1} sigue con ${kilos(hecha.pesoKg)} hasta llegar a ${r.max}.`
      peso = Math.min(peso, hecha.pesoKg)
    }
    if (pausa || ajuste) {
      series.push({ numero: i + 1, pesoKg: peso, reps: r.min })
      continue
    }
    const capacidad = peso === referencia ? capacidades[i] : capacidadEn(utiles, i, peso, r)
    let objetivo = capacidad?.valor
    if (objetivo === undefined && previa?.pesoKg === peso) {
      const perdida = perdidaEn(utiles, i, rangos)
      if (perdida) objetivo = previa.reps - perdida.valor
    }
    if (i === 0 && hecha.pesoKg !== peso) objetivo ??= ultima.find((s) => s.pesoKg === peso)?.reps
    let reps = acotar(objetivo ?? r.min, r)
    if (contradiccion) reps = Math.min(reps, acotar(hecha.reps, r))
    if (pendiente) reps = r.max
    series.push({ numero: i + 1, pesoKg: peso, reps })
  }

  const registro = `La última vez hiciste ${lista(ultima.map((s) => s.reps))}.`
  const progreso = pausa || ajuste || contradiccion ? null : serieConMargen(utiles, series, rangos)
  if (progreso) {
    const elegida = series[progreso.valor]!
    elegida.reps++
    motivo = `${registro} Prueba a llegar a ${elegida.reps} en la serie ${elegida.numero}.`
  }
  const baja = desdeKg !== null && series.some((s) => s.pesoKg! < desdeKg)
  if (baja && general.tipo === "baja" && referencia === general.pesoKg) motivo ??= general.motivo
  if (fallo && referencia !== desdeKg && referencia !== null && desdeKg !== null)
    motivo ??= `Con ${kilos(desdeKg)} hiciste ${fallo.reps} en la serie ${fallo.numero}. Prueba con ${kilos(referencia)} para llegar al mínimo.`
  if (fallo)
    motivo ??= `En el intento anterior hiciste ${fallo.reps} en la serie ${fallo.numero}, por debajo del mínimo. Repite antes de subir.`
  if (inestable)
    motivo ??= `${registro} Tus dos últimos resultados son muy distintos, así que conviene repetir.`
  if (!baja && desdeKg !== null && ultima[0]!.pesoKg !== desdeKg)
    motivo ??= `${registro} Empieza con ${kilos(desdeKg)} desde la primera serie.`
  if (!motivo) {
    const aumento = series.find(
      (s, i) =>
        s.reps > ultima[i]!.reps &&
        s.pesoKg === ultima[i]!.pesoKg &&
        (ultima[i]!.rir ?? 0) > rangos[i]!.rirMax,
    )
    if (aumento) {
      const reserva = ultima[aumento.numero - 1]!.rir
      motivo = `En la serie ${aumento.numero} te quedaba margen para ${reserva} más. Prueba a hacer ${aumento.reps}.`
    }
  }
  motivo ??= `${registro} Busca ${lista(series.map((s) => s.reps))} con el margen previsto.`
  return propuesta("personal", baja ? "baja" : "igual", desdeKg, series, motivo)
}

function motivoDePausa(
  checkin: Checkin | null | undefined,
  ajustes: AjustesDeFase | undefined,
  semanas: number,
  personal: boolean,
): string | null {
  if (checkin?.molestia === "dolor") return "Has indicado que te duele. No toca subir."
  if ((ajustes?.factorSeries ?? 1) < 1)
    return "Estás en semana de descarga. Deja margen en cada serie."
  if (semanas >= SEMANAS_PARADO)
    return `Llevas ${semanas} semanas sin hacerlo. Retómalo sin apurar.`
  if (personal && (checkin?.sensacion ?? 5) <= 2)
    return "Has indicado que tienes poca energía. Quédate en el mínimo de cada serie."
  return null
}

function marcaValida({ reps, pesoKg }: SerieDeHistorial, conPeso: boolean): boolean {
  if (!Number.isInteger(reps) || reps <= 0) return false
  return conPeso ? pesoKg !== null && pesoKg > 0 && Number.isFinite(pesoKg) : pesoKg === null
}

export function proponerPersonal({
  ejercicio,
  historial,
  hoy,
  ajustes,
  checkin,
}: EntradaPersonal): PropuestaPersonal | null {
  if ((ajustes?.factorCarga ?? 1) !== 1 || !ejercicio.series.length) return null
  const rangos = ejercicio.series.map((s) => rangoDe(ejercicio, s))
  if (!rangos.every((r): r is Rango => r !== null)) return null
  const conPeso = llevaPeso(ejercicio)
  const recientes = historial
    .slice(-MAX_SESIONES)
    .filter(
      (s) =>
        s.prescrito.ejercicioId === ejercicio.ejercicioId &&
        s.series.length &&
        s.series.every((m) => marcaValida(m, conPeso)),
    )
  const reciente = recientes.at(-1)
  if (!reciente) return null
  const utiles = recientes.filter((s) => comparable(s, rangos, conPeso))
  const personal =
    utiles.length >= 2 &&
    (descartada(reciente) || utiles.at(-1) === reciente) &&
    ejercicio.series.every((s) => s.pesoKg === null)
  const ultima = personal ? utiles.at(-1)! : reciente
  const semanasParado = Math.floor((Date.parse(hoy) - Date.parse(reciente.fecha)) / (7 * 86400000))
  const pausa = motivoDePausa(checkin, ajustes, semanasParado, personal)
  // Una descarga quita la subida, pero no la bajada que habría tocado sin ella.
  const general = proponerCarga({ ejercicio, hechas: ultima.series, ajustes, semanasParado })
  if (!general) return null
  const datos = personal ? utiles : recientes
  const { mayor, ultimo } = pesosConseguidos(datos, rangos)
  const maximo = Math.max(...reciente.series.map((s) => s.pesoKg ?? 0))
  let limite =
    mayor !== null && Math.max(general.desdeKg ?? 0, maximo) > mayor * (1 + TOPE)
      ? limiteDeCarga(ejercicio, datos, mayor)
      : null
  if (pausa && conPeso) {
    const actual = proponerCarga({ ejercicio, hechas: reciente.series })
    limite = Math.min(limite ?? maximo, maximo)
    if (actual?.tipo === "baja") {
      const p = generalConSeries(actual, reciente, rangos, pausa, limite)
      return personal ? { ...p, base: "personal" } : p
    }
  }
  if (!personal) return generalConSeries(general, ultima, rangos, pausa, limite)
  let partida = ultimo ?? general.desdeKg
  // Tras fallar todas las series, deshaz un salto antes de volver a intentarlo.
  if (ultimo === null && partida !== null && general.tipo === "baja") {
    const salto = saltoDeCarga(ejercicio, partida)
    if (salto && salto < partida) partida = limpio(partida - salto)
  }
  const referencia = limite !== null && partida !== null ? Math.min(limite, partida) : partida
  return personalizar(ejercicio, utiles, rangos, general, referencia, pausa)
}

export function personalParaLaProxima(
  entrada: Omit<EntradaPersonal, "checkin">,
): PropuestaPersonal | null {
  if ((entrada.ajustes?.factorSeries ?? 1) < 1) return null
  const ultima = entrada.historial.at(-1)
  const propuesta = proponerPersonal(entrada)
  if (!propuesta) return null
  return {
    ...propuesta,
    titulo: propuesta.titulo.replace(/^Hoy, /, "La próxima vez, "),
    motivo:
      ultima && descartada(ultima)
        ? propuesta.motivo
        : propuesta.motivo.replace("La última vez hiciste", "Hoy has hecho"),
  }
}
