import type {
  AjustesDeFase,
  Anterior,
  EjercicioPrescrito,
  SeriePrescrita,
} from "@alpha-omega/shared"

import { materialDelEjercicio } from "../../catalogo-ejercicios/material-ejercicio"
import { normalizar } from "../../lib/busqueda"
import { decimal, llevaPeso, modoDeRir, type SerieReal } from "./campos-serie"

/**
 * Qué peso toca hoy y por qué. Doble progresión: primero repeticiones, después kilos.
 * El criterio, sus fuentes y los saltos de cada material están en docs/PROGRESION.md.
 */
export type Propuesta = {
  tipo: "sube" | "igual" | "baja"
  titulo: string
  motivo: string
  /** Peso propuesto. `null` si no hay uno solo que recomendar. */
  pesoKg: number | null
  /** Peso del que se parte, para poder quedarse en él. */
  desdeKg: number | null
}

type SerieHecha = { numero: number; pesoKg: number | null; reps: number; rir: number | null }
export type Rango = { min: number; max: number; rirMin: number; rirMax: number }

/** Por el nombre, para que cliente y entrenador vean la misma cifra sin leer el catálogo. */
const PIERNA =
  /\b(sentadillas?|hack|prensa|zancadas?|bulgaras?|subidas?|peso muerto|rack pull|pull through|buenos dias|hip thrust|puentes?|gluteos?|cuadriceps|femoral(es)?|isquios?|isquiotibial(es)?|aductor(es)?|abductor(es)?|gemelos?|soleo|talon(es)?|puntas|pantorrillas?|hiperextension inversa|(empujes?|extension|elevacion|abduccion|aduccion) de caderas?|(extension|flexion|curl) de (piernas?|rodillas?))\b/
/** Una subida no pasa del 10 % de la carga; por cada repetición de más, un 4 %. */
export const TOPE = 0.1
export const POR_REPETICION = 0.04
export const SEMANAS_PARADO = 4

export const limpio = (kg: number): number => Number(kg.toFixed(3))
export const kilos = (kg: number): string => `${decimal(limpio(kg))} kg`

/** El salto más pequeño que existe de verdad en ese material. `null`: no se carga con kilos. */
export function saltoDeCarga(
  ejercicio: Pick<EjercicioPrescrito, "nombre" | "subidaKg">,
  pesoKg: number,
): number | null {
  if (ejercicio.subidaKg !== undefined) return ejercicio.subidaKg
  switch (materialDelEjercicio(ejercicio.nombre)) {
    case "Mancuernas":
      return pesoKg < 10 ? 1 : 2
    case "Kettlebell":
      return 4
    case "Banda":
    case "Suspensión":
    case "Balón":
      return null
    default:
      return pesoKg >= 50 && PIERNA.test(normalizar(ejercicio.nombre)) ? 5 : 2.5
  }
}

export function rangoDe(ejercicio: EjercicioPrescrito, serie: SeriePrescrita): Rango | null {
  if (serie.tipoMedicion !== "repeticiones") return null
  return {
    min: serie.repeticiones,
    max: serie.repeticionesMax ?? serie.repeticiones,
    // Sin objetivo del entrenador se toma el margen habitual: acabar con 1–3 en reserva.
    rirMin: ejercicio.rir?.min ?? 1,
    rirMax: ejercicio.rir?.max ?? 3,
  }
}

/** Repeticiones que sobraron por encima del tope del rango y del RIR más holgado. */
const sobra = (s: SerieHecha, r: Rango): number => s.reps + (s.rir ?? 0) - (r.max + r.rirMax)
/** Repeticiones que faltaron para el mínimo con su reserva. */
export const falta = (s: SerieHecha, r: Rango): number =>
  r.min + r.rirMin - (s.reps + (s.rir ?? r.rirMin))

function subir(peso: number, salto: number, margen: number, fijado: boolean): number {
  const pasos = fijado
    ? 1
    : Math.max(1, Math.floor((peso * Math.min(TOPE, POR_REPETICION * margen)) / salto))
  return limpio(peso + pasos * salto)
}

function bajar(peso: number, salto: number, deficit: number): number | null {
  const pasos = Math.max(1, Math.floor((peso * Math.min(0.2, POR_REPETICION * deficit)) / salto))
  const nuevo = limpio(peso - pasos * salto)
  return nuevo > 0 ? nuevo : null
}

export const lista = (numeros: number[]): string =>
  numeros.length < 2
    ? String(numeros[0] ?? "")
    : numeros.slice(0, -1).join(", ") + " y " + numeros.at(-1)

const repeticiones = (n: number): string => (n === 1 ? "1 repetición" : `${n} repeticiones`)

/** Regla común para la sesión de hoy, el final del ejercicio y la ficha del entrenador. */
export function proponerCarga({
  ejercicio,
  hechas,
  ajustes,
  semanasParado = 0,
}: {
  ejercicio: EjercicioPrescrito
  hechas: readonly SerieHecha[]
  ajustes?: AjustesDeFase
  semanasParado?: number
}): Propuesta | null {
  // Con un porcentaje de fase, la carga ya la decide el entrenador.
  if (ajustes?.factorCarga !== undefined && ajustes.factorCarga !== 1) return null
  if ((ejercicio.seccion ?? "principal") !== "principal" || hechas.length === 0) return null
  const rangos = ejercicio.series.map((s) => rangoDe(ejercicio, s))
  if (rangos.some((r) => r === null)) return null
  const rango = (numero: number): Rango => (rangos[numero - 1] ?? rangos.at(-1))!
  const conPeso = llevaPeso(ejercicio)
  const pesos = hechas.map((s) => s.pesoKg)
  if (conPeso !== pesos.every((p) => p !== null && p > 0)) return null

  // Si hubo varios pesos manda el mayor: al calibrar es el último que se encontró.
  const peso = conPeso ? Math.max(...pesos.map(Number)) : null
  const modo = modoDeRir(ejercicio)
  const rirFinal = hechas.at(-1)!.rir
  const validas = hechas
    .filter((s) => s.pesoKg === peso)
    .map((s) => ({
      ...s,
      // Si solo se pregunta al final, las series anteriores tuvieron al menos esa reserva.
      // Si el entrenador no lo pide, la doble progresión funciona solo con repeticiones.
      rir:
        s.rir ??
        (modo === "alFinalizarEjercicio"
          ? rirFinal
          : modo === "desactivado"
            ? rango(s.numero).rirMin
            : null),
    }))
  const uniforme = validas.length === hechas.length
  const completas = hechas.length >= ejercicio.series.length
  const pautas = ejercicio.series.flatMap((s) => (s.pesoKg === null ? [] : [s.pesoKg]))
  // Fue subiendo porque las primeras le sobraban: repetirlas sería volver a empezar de menos.
  const buscandoPeso =
    peso !== null &&
    !uniforme &&
    pautas.length === 0 &&
    hechas.every((s, i) => i === 0 || s.pesoKg! >= hechas[i - 1]!.pesoKg!) &&
    hechas.every((s) => s.pesoKg === peso || sobra(s, rango(s.numero)) > 0)
  const igual = (motivo: string, sinPeso = "Mismo objetivo"): Propuesta | null => {
    // Si el entrenador ya ha puesto otros kilos, mandan los suyos.
    if (peso !== null && pautas.some((kg) => kg !== peso)) return null
    const unico = uniforme || ejercicio.calibrar === true
    return {
      tipo: "igual",
      titulo: peso === null ? sinPeso : unico ? `Mismo peso: ${kilos(peso)}` : "Mismos pesos",
      motivo,
      pesoKg: unico ? peso : null,
      desdeKg: peso,
    }
  }
  if (ajustes?.factorSeries !== undefined && ajustes.factorSeries < 1)
    return igual("Semana de descarga: menos series y sin apurar.", "Hoy, sin apurar")

  const hizo = lista(validas.map((s) => s.reps))
  const tope = Math.max(...validas.map((s) => rango(s.numero).max))
  const cortas = validas.filter(
    (s) => s.reps < rango(s.numero).min && falta(s, rango(s.numero)) > 0,
  )
  if (cortas.length * 2 >= validas.length) {
    const salto = peso === null ? null : saltoDeCarga(ejercicio, peso)
    // La primera serie es la fresca: en las siguientes, parte de lo que falta es cansancio.
    const deficit = falta(validas[0]!, rango(validas[0]!.numero))
    // Nunca por debajo de otro peso con el que ese día sí llegó.
    const conseguido = Math.max(
      0,
      ...hechas.filter((s) => s.reps >= rango(s.numero).min).map((s) => s.pesoKg ?? 0),
    )
    const bajada = peso === null || salto === null ? null : bajar(peso, salto, deficit)
    const nuevo = bajada && conseguido < peso! ? Math.max(bajada, conseguido) : bajada
    const minimo = Math.min(...cortas.map((s) => rango(s.numero).min))
    const motivo = `La última vez hiciste ${hizo} y el mínimo es ${minimo}.`
    if (nuevo === null) return igual(motivo, `Llega primero a ${minimo}`)
    if (pautas.length > 0 && pautas.every((kg) => kg <= nuevo)) return null
    return { tipo: "baja", titulo: `Hoy, ${kilos(nuevo)}`, motivo, pesoKg: nuevo, desdeKg: peso }
  }

  const alTope = validas.every((s) => s.reps >= rango(s.numero).max)
  const todas = completas && (uniforme || ejercicio.calibrar === true)
  if (!alTope || !todas) {
    if (buscandoPeso)
      return {
        tipo: "igual",
        titulo: `Hoy, ${kilos(peso)} en todas`,
        motivo: `La última vez hiciste ${hizo} con ese peso, y con menos te sobraba.`,
        pesoKg: peso,
        desdeKg: peso,
      }
    const meta = `Cuando hagas ${tope} ${uniforme || peso === null ? "" : `con ${kilos(peso)} `}en todas las series, toca subir.`
    return igual(
      `La última vez hiciste ${hizo}. ${peso === null ? `El tope son ${tope}.` : meta}`,
      "Busca una repetición más",
    )
  }
  if (validas.some((s) => s.rir === null))
    return igual("Llegaste al tope, pero faltó apuntar el RIR. Con él se sabe si toca subir.")
  if (validas.some((s) => s.rir! < rango(s.numero).rirMin))
    return igual(`Llegaste a ${tope}, pero muy justo. Repite y termina con más margen.`)
  if (semanasParado >= SEMANAS_PARADO)
    return igual(`Llevas ${semanasParado} semanas sin hacerlo. Retómalo con el mismo peso.`)

  const reserva = Math.min(...validas.map((s) => s.rir!))
  const logro = `La última vez hiciste ${hizo}${peso === null ? "" : ` con ${kilos(peso)}`} y te quedaban ${reserva === 5 ? "5 o más" : reserva}.`
  const salto = peso === null ? null : saltoDeCarga(ejercicio, peso)
  if (peso === null || salto === null)
    return {
      tipo: "sube",
      titulo: `Hoy, ${repeticiones(tope + 1)}`,
      motivo: `${logro} Suma una por serie o pide una variante más difícil.`,
      pesoKg: null,
      desdeKg: null,
    }
  const margen = Math.min(...validas.map((s) => sobra(s, rango(s.numero))))
  const fijado = ejercicio.subidaKg !== undefined
  const nuevo = subir(peso, salto, margen, fijado)
  // Con mancuernas ligeras el siguiente peso puede ser un 20 %: antes se ganan repeticiones.
  const extra = Math.min(...validas.map((s) => s.reps - rango(s.numero).max))
  if (!fijado && nuevo > peso * (1 + TOPE) && extra < 2 && margen < 2)
    return igual(
      `El siguiente peso es ${kilos(nuevo)}, un salto grande. Haz antes ${tope + 2} en todas.`,
    )
  if (pautas.length > 0 && pautas.every((kg) => kg >= nuevo)) return null
  return {
    tipo: "sube",
    titulo: `Hoy, ${kilos(nuevo)}`,
    motivo: logro,
    pesoKg: nuevo,
    desdeKg: peso,
  }
}

function seriesDeAnterior(anterior: Anterior): SerieHecha[] {
  return (anterior.series ?? []).flatMap(({ numero, valores }) =>
    valores.tipoMedicion === "repeticiones" && valores.repeticiones !== null
      ? [
          {
            numero,
            pesoKg: valores.pesoKg,
            reps: valores.repeticiones,
            rir: valores.rir ?? null,
          },
        ]
      : [],
  )
}

function seriesDeHoy(
  ejercicio: EjercicioPrescrito,
  registros: ReadonlyMap<string, SerieReal>,
): SerieHecha[] {
  const numero = (texto: string): number | null => {
    const n = Number(texto.replace(",", "."))
    return texto.trim() === "" || !Number.isFinite(n) ? null : n
  }
  return ejercicio.series.flatMap((prescrita, i) => {
    const real = registros.get(prescrita.id)
    const reps = real?.hecha ? numero(real.valor) : null
    return reps === null
      ? []
      : [
          {
            numero: i + 1,
            pesoKg: numero(real!.peso) ?? prescrita.pesoKg,
            reps,
            rir: real!.rir ?? null,
          },
        ]
  })
}

/** Lo que toca hoy a partir de la última vez. Las fechas son días de calendario. */
export function propuestaDeHoy(
  ejercicio: EjercicioPrescrito,
  anterior: Anterior | undefined,
  hoy: string,
  ajustes?: AjustesDeFase,
): Propuesta | null {
  if (!anterior || anterior.ejercicioId !== ejercicio.ejercicioId) return null
  const dias = (Date.parse(hoy) - Date.parse(anterior.fecha.slice(0, 10))) / 86_400_000
  return proponerCarga({
    ejercicio,
    hechas: seriesDeAnterior(anterior),
    ajustes,
    semanasParado: Math.max(0, Math.floor(dias / 7)),
  })
}

/** Con el ejercicio resuelto: lo que se encontrará la próxima vez. */
export function propuestaParaLaProxima(
  ejercicio: EjercicioPrescrito,
  registros: ReadonlyMap<string, SerieReal>,
  ajustes?: AjustesDeFase,
): Propuesta | null {
  // La semana de descarga no dice nada de la siguiente.
  if ((ajustes?.factorSeries ?? 1) < 1) return null
  const propuesta = proponerCarga({
    ejercicio,
    hechas: seriesDeHoy(ejercicio, registros),
    ajustes,
  })
  if (!propuesta) return null
  return {
    ...propuesta,
    titulo: propuesta.titulo.replace(/^Hoy, /, "La próxima vez, "),
    motivo: propuesta.motivo.replace("La última vez hiciste", "Hoy has hecho"),
  }
}

/**
 * Entre series. El RIR se estima con un error de una repetición, así que solo se cambia
 * el peso cuando la serie se aleja dos o más de lo que buscaba el entrenador.
 */
export function ajusteEntreSeries(
  ejercicio: EjercicioPrescrito,
  registros: ReadonlyMap<string, SerieReal>,
  numero: number,
): Propuesta | null {
  const previa = seriesDeHoy(ejercicio, registros)
    .filter((s) => s.numero < numero)
    .at(-1)
  const prescrita = previa && ejercicio.series[previa.numero - 1]
  const rango = prescrita ? rangoDe(ejercicio, prescrita) : null
  if (
    !previa ||
    !rango ||
    previa.rir === null ||
    !previa.pesoKg ||
    (ejercicio.seccion ?? "principal") !== "principal"
  )
    return null
  const salto = saltoDeCarga(ejercicio, previa.pesoKg)
  if (salto === null) return null
  const de = `En la serie ${previa.numero} hiciste ${previa.reps} con RIR ${previa.rir === 5 ? "5+" : previa.rir}`
  const margen = sobra(previa, rango)
  if (margen >= 2) {
    const nuevo = subir(previa.pesoKg, salto, margen, false)
    return {
      tipo: "sube",
      titulo: `Prueba ${kilos(nuevo)}`,
      motivo: `${de}: te sobraba peso.`,
      pesoKg: nuevo,
      desdeKg: previa.pesoKg,
    }
  }
  // Sobró mucho, pero aún caben repeticiones en el rango: primero esas.
  if (previa.reps < rango.max && previa.rir >= rango.rirMax + 2)
    return {
      tipo: "igual",
      titulo: `Mismo peso, busca ${Math.min(rango.max, previa.reps + previa.rir - rango.rirMax)}`,
      motivo: `${de}: puedes hacer más repeticiones.`,
      pesoKg: previa.pesoKg,
      desdeKg: previa.pesoKg,
    }
  const deficit = falta(previa, rango)
  const nuevo = deficit >= 2 ? bajar(previa.pesoKg, salto, deficit) : null
  if (nuevo === null) return null
  return {
    tipo: "baja",
    titulo: `Prueba ${kilos(nuevo)}`,
    motivo: `${de}: vas más justo de lo previsto.`,
    pesoKg: nuevo,
    desdeKg: previa.pesoKg,
  }
}

/** Primera vez con un ejercicio sin kilos fijados: cómo encontrar el peso. */
export function pistaDeCalibracion(ejercicio: EjercicioPrescrito): string | null {
  const rango = ejercicio.series[0] ? rangoDe(ejercicio, ejercicio.series[0]) : null
  if (!rango || !llevaPeso(ejercicio)) return null
  return `Elige un peso con el que podrías hacer unas ${rango.max + rango.rirMin} repeticiones y para en ${rango.max}.`
}
