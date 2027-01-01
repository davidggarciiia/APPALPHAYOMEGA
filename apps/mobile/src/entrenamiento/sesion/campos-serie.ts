import type { Anterior } from "@alpha-omega/shared"
import type { BarraAjusteProps } from "../../componentes/barra-ajuste"
import type { CeldaSerie } from "../../componentes/fila-serie"
import type { EdicionRegistro, EjercicioConDistancia, SerieConDistancia } from "../registro-modelo"

export type SerieReal = EdicionRegistro["series"][number]
type Unidad = SerieConDistancia["tipoMedicion"]

export const UNIDADES = {
  repeticiones: { cabecera: "REPS", corta: "REPS", ajuste: "reps", maximo: 10000 },
  tiempo: { cabecera: "SEG", corta: "S", ajuste: "seg", maximo: 86400 },
  distancia: { cabecera: "M", corta: "M", ajuste: "m", maximo: 100000 },
} as const satisfies Record<
  Unidad,
  { cabecera: string; corta: string; ajuste: "reps" | "seg" | "m"; maximo: number }
>

export function decimal(valor: number): string {
  return String(valor).replace(".", ",")
}

/** La dosis prescrita es también la sugerencia al marcar una celda vacía. */
export function cantidadObjetivo(serie: SerieConDistancia): number {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return serie.repeticiones
    case "tiempo":
      return serie.segundos
    case "distancia":
      return serie.metros
  }
}

/**
 * Carga con la que arranca una celda de peso vacía: la pauta del entrenador; si no
 * hay, la última serie del ejercicio ya escrita en esta sesión; después, la de la fase,
 * la que toca hoy por progresión y, por último, lo que se levantó la última vez («Anterior»). Es solo una sugerencia:
 * no se registra hasta que el cliente la ajusta o marca la serie.
 */
export function cargaDePartida(
  ejercicio: EjercicioConDistancia,
  series: readonly SerieReal[] | ReadonlyMap<string, SerieReal>,
  serieId: string,
  sugerenciaDeFase: number | null = null,
  anterior?: Pick<Anterior, "valores" | "series">,
  propuestaKg: number | null = null,
): number | null {
  const indice = ejercicio.series.findIndex((serie) => serie.id === serieId)
  if (indice < 0) return null
  const pautada = ejercicio.series[indice]!.pesoKg
  if (pautada !== null) return pautada
  for (let i = indice - 1; i >= 0; i--) {
    const origen = ejercicio.series[i]!
    if (origen.tipoMedicion !== ejercicio.series[indice]!.tipoMedicion) continue
    const anteriorEnSesion =
      "get" in series ? series.get(origen.id) : series.find((real) => real.serieId === origen.id)
    if (!anteriorEnSesion || anteriorEnSesion.omitida) continue
    const texto = anteriorEnSesion.peso.trim()
    if (texto === "") continue
    const valor = Number(texto.replace(",", "."))
    if (Number.isFinite(valor) && valor >= 0) return valor
  }
  if (sugerenciaDeFase !== null) return sugerenciaDeFase
  if (propuestaKg !== null) return propuestaKg
  const tipo = ejercicio.series[indice]!.tipoMedicion
  const previa = anterior?.series?.find((serie) => serie.numero === indice + 1)?.valores
  if (previa?.tipoMedicion === tipo && previa.pesoKg !== null) return previa.pesoKg
  return anterior?.valores.tipoMedicion === tipo ? anterior.valores.pesoKg : null
}

/** La pantalla deriva su única barra fija de la serie enfocada. */
export function ajusteDeSerie(
  ejercicio: EjercicioConDistancia,
  real: SerieReal,
  celda: CeldaSerie,
  sugerenciaCarga: number | null = null,
): Pick<
  BarraAjusteProps,
  "unidad" | "valor" | "subidaKg" | "objetivo" | "objetivoMaximo" | "minimo" | "maximo"
> | null {
  const prescrita = ejercicio.series.find((serie) => serie.id === real.serieId)
  if (!prescrita) return null
  const numero = (texto: string, sugerido: number | null): number | null => {
    if (texto.trim() === "") return sugerido
    const valor = Number(texto.replace(",", "."))
    return Number.isFinite(valor) ? valor : null
  }
  if (celda === "peso")
    return {
      unidad: "kg",
      valor: numero(real.peso, prescrita.pesoKg ?? sugerenciaCarga),
      subidaKg: ejercicio.subidaKg,
      minimo: 0,
      maximo: 1000,
    }
  if (celda === "rir")
    return {
      unidad: "rir",
      valor: real.rir ?? null,
      objetivo: ejercicio.rir?.min,
      objetivoMaximo: ejercicio.rir?.max,
      minimo: 0,
      maximo: 5,
    }
  return {
    unidad: UNIDADES[prescrita.tipoMedicion].ajuste,
    valor: numero(real.valor, cantidadObjetivo(prescrita)),
    minimo: 1,
    maximo: UNIDADES[prescrita.tipoMedicion].maximo,
  }
}

/** Las rutinas anteriores sin preferencia muestran RIR en trabajo por repeticiones.
 * Una indicación explícita del entrenador siempre tiene prioridad. */
export function modoDeRir(
  ejercicio: Pick<EjercicioConDistancia, "modoRir" | "rir"> & {
    series: readonly { tipoMedicion: string }[]
  },
): NonNullable<EjercicioConDistancia["modoRir"]> {
  if (ejercicio.modoRir) return ejercicio.modoRir
  if (ejercicio.rir) return "cadaSerie"
  return ejercicio.series.some((s) => s.tipoMedicion === "repeticiones")
    ? "cadaSerie"
    : "desactivado"
}

export function llevaPeso(ejercicio: EjercicioConDistancia): boolean {
  return (
    ejercicio.tipoCarga !== "sinCarga" &&
    (ejercicio.tipoCarga === "conCargaExterna" ||
      ejercicio.calibrar === true ||
      ejercicio.series.some((serie) => serie.pesoKg !== null))
  )
}

/** Solo completa los campos vacíos, respetando lo que ya escribió la persona. */
export function completarSerie(
  real: SerieReal,
  prescrita: SerieConDistancia,
  mostrarPeso: boolean,
  pesoSugerido: number | null,
): Partial<SerieReal> {
  return {
    hecha: true,
    omitida: undefined,
    ...(real.valor.trim() === "" && {
      valor: String(cantidadObjetivo(prescrita)),
    }),
    ...(real.peso.trim() === "" &&
      mostrarPeso &&
      pesoSugerido !== null && { peso: decimal(pesoSugerido) }),
  }
}
