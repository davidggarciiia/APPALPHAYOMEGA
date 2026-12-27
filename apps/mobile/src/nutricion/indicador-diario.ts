import { leerDecimal, miles, pesoLegible, suenoLegible } from "../seguimiento/modelo"

export type Dato = "pesoKg" | "pasos" | "suenoMin" | "cinturaCm"

export const EDICION: Record<
  Dato,
  {
    titulo: string
    texto: string
    etiqueta: string
    teclado: "decimal-pad" | "number-pad"
    salto: number
    unidad: string
    minimo: number
    maximo: number
  }
> = {
  pesoKg: {
    titulo: "Peso en ayunas",
    salto: 0.1,
    unidad: "kg",
    minimo: 30,
    maximo: 400,
    texto: "Pésate al levantarte, antes de desayunar.",
    etiqueta: "Peso (kg)",
    teclado: "decimal-pad",
  },
  pasos: {
    titulo: "Pasos de hoy",
    salto: 100,
    unidad: "pasos",
    minimo: 0,
    maximo: 100000,
    texto: "Los que marque tu móvil o tu reloj.",
    etiqueta: "Pasos",
    teclado: "number-pad",
  },
  suenoMin: {
    titulo: "Sueño",
    salto: 15,
    unidad: "min",
    minimo: 0,
    maximo: 1440,
    texto: "¿Cuánto dormiste anoche? Por ejemplo, 7 horas y 40 minutos.",
    etiqueta: "Horas dormidas",
    teclado: "number-pad",
  },
  cinturaCm: {
    titulo: "Cintura",
    salto: 0.1,
    unidad: "cm",
    minimo: 30,
    maximo: 300,
    texto: "Mídete como te indicó tu entrenador.",
    etiqueta: "Cintura (cm)",
    teclado: "decimal-pad",
  },
}

export function cmLegible(cm: number): string {
  return `${String(cm).replace(".", ",")} cm`
}

export function textoInicial(dato: Dato, valor: number | null): string {
  if (valor === null) return ""
  if (dato === "pesoKg" || dato === "cinturaCm") return String(valor).replace(".", ",")
  // El sueño tiene dos campos: aquí van las horas; los minutos, en `minutosIniciales`.
  if (dato === "suenoMin") return String(Math.floor(valor / 60))
  return String(valor)
}

/** Los minutos del sueño guardado, para su segundo campo. */
export function minutosIniciales(valor: number | null): string {
  return valor === null ? "" : String(valor % 60)
}

/** Horas y minutos en dos campos de cifras: sin signos que el teclado no tenga. */
export function leerHorasYMinutos(
  horas: string,
  minutos: string,
): { suenoMin: number | null } | string {
  const h = horas.trim()
  const m = minutos.trim()
  if (h === "" && m === "") return { suenoMin: null }
  const error = "Escribe las horas (0 a 24) y los minutos (0 a 59) con cifras. Por ejemplo, 7 y 40."
  if (!/^\d{0,2}$/.test(h) || !/^\d{0,2}$/.test(m)) return error
  const total = Number(h || "0") * 60 + Number(m || "0")
  return Number(m || "0") < 60 && total <= 1440 ? { suenoMin: total } : error
}

export function valorConUnidad(dato: Dato, valor: number): string {
  switch (dato) {
    case "pesoKg":
      return pesoLegible(valor)
    case "cinturaCm":
      return cmLegible(valor)
    case "pasos":
      return miles(valor) + " pasos"
    case "suenoMin":
      return suenoLegible(valor)
  }
}

/** Un campo vacío se distingue del cero y de una entrada mal formada. */
export function leerIndicador(
  dato: Dato,
  texto: string,
  minutosTexto: string,
): number | null | string {
  const valor = texto.trim()
  if (dato === "suenoMin") {
    const sueno = leerHorasYMinutos(valor, minutosTexto)
    return typeof sueno === "string" ? sueno : sueno.suenoMin
  }
  if (valor === "") return null
  if (dato === "pasos") {
    // Un único grupo de miles. Quitar todos los puntos convertiría 8.5 en 85.
    const valido = /^(?:\d{1,6}|\d{1,3}[. \u00a0\u202f]\d{3})$/.test(valor)
    const pasos = Number(valor.replace(/[. \u00a0\u202f]/, ""))
    return valido && pasos <= EDICION.pasos.maximo
      ? pasos
      : "Escribe los pasos con cifras, hasta 100.000."
  }
  const decimal = leerDecimal(valor)
  const { minimo, maximo, unidad } = EDICION[dato]
  if (decimal !== null && decimal >= minimo && decimal <= maximo)
    return Math.round(decimal * 10) / 10
  const nombre = dato === "cinturaCm" ? "una cintura" : "un peso"
  return "Escribe " + nombre + " entre " + minimo + " y " + maximo + " " + unidad + "."
}

export function ajustarIndicador(
  dato: Dato,
  actual: number | string | null,
  signo: -1 | 1,
): number | null {
  if (typeof actual !== "number") return null
  const { salto, minimo, maximo } = EDICION[dato]
  const propuesto = (Math.round(actual * 10) + signo * Math.round(salto * 10)) / 10
  return propuesto >= minimo && propuesto <= maximo ? propuesto : null
}
