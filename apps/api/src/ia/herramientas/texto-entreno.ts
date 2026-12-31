import type { EjercicioEnRutina, SeriePrescrita, ValoresEjecutados } from "@alpha-omega/shared"

import { fechaSql } from "../../agenda/fechas.js"

export const DIAS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
] as const

/** Sin tildes, mayúsculas ni espacios de más. La eñe se conserva, como en el catálogo. */
export function plegar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/(?!\u0303)[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
}

const CONECTORES = new Set(
  "a al con de del el en la las los para por un una y".split(" ").map(plegar),
)

function palabrasClave(texto: string): string[] {
  return plegar(texto)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p !== "" && !CONECTORES.has(p))
    .map((p) => (p.length > 2 ? p.replace(/(?:es|s|e)$/, "") : p))
}

/** «Press banca con barra» y «press de banca con barra» comparten clave; sus variantes, no. */
export function claveDeNombre(texto: string): string {
  return palabrasClave(texto).sort().join(" ")
}

function pares(texto: string): Set<string> {
  const plano = ` ${plegar(texto)} `
  return new Set(Array.from({ length: plano.length - 1 }, (_, i) => plano.slice(i, i + 2)))
}

/** Cuánto se parecen dos nombres, de 0 a 2: palabras en común y letras en común. */
export function parecido(buscado: string, nombre: string): number {
  const pedidas = palabrasClave(buscado)
  const tiene = new Set(palabrasClave(nombre))
  const comunes = pedidas.filter((p) => tiene.has(p)).length
  const [a, b] = [pares(buscado), pares(nombre)]
  const juntos = [...a].filter((p) => b.has(p)).length
  return comunes / Math.max(1, pedidas.length) + (2 * juntos) / (a.size + b.size)
}

/** 1 = lunes … 7 = domingo. */
export function numeroDeDia(fecha: string): number {
  return ((fechaSql(fecha).getUTCDay() + 6) % 7) + 1
}

/** «martes», «Mar» o 2 → 2. Nulo si no es un día. */
export function leerDia(dia: string | number): number | null {
  const texto = plegar(String(dia))
  if (/^[1-7]$/.test(texto)) return Number(texto)
  if (texto.length < 3) return null
  const indice = DIAS.findIndex((nombre) => plegar(nombre).startsWith(texto))
  return indice < 0 ? null : indice + 1
}

export function fechaConDia(fecha: string): string {
  return `${DIAS[numeroDeDia(fecha) - 1]} ${fecha}`
}

export const numero = (valor: number): string => String(valor).replace(".", ",")

export function contar(cantidad: number, singular: string, plural = `${singular}s`): string {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`
}

export const NIVEL_DE_MOLESTIA = { verde: "verde", ambar: "ámbar", rojo: "rojo" } as const

export function nombreCompleto(persona: { nombre: string; apellidos: string | null }): string {
  return [persona.nombre, persona.apellidos].filter(Boolean).join(" ")
}

/** 8, «8», «8-10», «8–10» u «8 a 10» → { min, max }. */
export function leerRango(valor: string | number): { min: number; max: number } | null {
  const partes = String(valor)
    .trim()
    .split(/\s*(?:[–-]|\ba\b)\s*/)
  if (partes.length > 2 || !partes.every((p) => /^\d+$/.test(p))) return null
  const min = Number(partes[0])
  const max = Number(partes.at(-1))
  return max < min ? null : { min, max }
}

export function rango(min: number, max = min): string {
  return max === min ? String(min) : `${min}-${max}`
}

function objetivo(serie: SeriePrescrita): string {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return rango(serie.repeticiones, serie.repeticionesMax)
    case "tiempo":
      return tiempo(serie.segundos)
    case "distancia":
      return `${serie.metros} m`
  }
}

const tiempo = (segundos: number): string =>
  segundos >= 120 && segundos % 60 === 0 ? `${segundos / 60} min` : `${segundos} s`

type Pautado = Pick<
  EjercicioEnRutina,
  "series" | "calibrar" | "tipoCarga" | "rir" | "descanso" | "dosis"
>

/** «4 × 6-8 · 60 kg · RIR 2 · descanso 2 min». Las series distintas se separan con «+». */
export function pautaEnTexto(ejercicio: Pautado): string {
  const grupos: { texto: string; veces: number }[] = []
  for (const serie of ejercicio.series) {
    const texto = objetivo(serie) + (serie.pesoKg === null ? "" : ` · ${numero(serie.pesoKg)} kg`)
    const ultimo = grupos.at(-1)
    if (ultimo?.texto === texto) ultimo.veces++
    else grupos.push({ texto, veces: 1 })
  }
  const sinKilos = ejercicio.series.every((s) => s.pesoKg === null)
  return [
    grupos.map(({ texto, veces }) => `${veces} × ${texto}`).join(" + "),
    ejercicio.calibrar && "por calibrar",
    sinKilos &&
      !ejercicio.calibrar &&
      ejercicio.tipoCarga === "conCargaExterna" &&
      "kilos sin fijar",
    ejercicio.rir && `RIR ${rango(ejercicio.rir.min, ejercicio.rir.max)}`,
    ejercicio.descanso && `descanso ${ejercicio.descanso}`,
    ejercicio.dosis,
  ]
    .filter(Boolean)
    .join(" · ")
}

/** «60 kg × 8 (RIR 2)». */
export function hechoEnTexto(valores: ValoresEjecutados): string {
  const cantidad =
    valores.tipoMedicion === "repeticiones"
      ? String(valores.repeticiones)
      : valores.tipoMedicion === "tiempo"
        ? tiempo(valores.segundos)
        : `${valores.metros} m`
  const peso = valores.pesoKg === null ? "" : `${numero(valores.pesoKg)} kg × `
  const rir = valores.rir === undefined || valores.rir === null ? "" : ` (RIR ${valores.rir})`
  return peso + cantidad + rir
}
