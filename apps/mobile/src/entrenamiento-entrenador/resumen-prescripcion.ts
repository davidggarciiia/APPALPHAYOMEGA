import {
  convertirSerie,
  unidadCorta,
  type EjercicioEditable,
  type SerieEditable,
  type SesionEditable,
} from "./editor-modelo"
import { SeriePrescritaSchema } from "@alpha-omega/shared"
import { textoRir } from "../entrenamiento/sesion/modelo"

/** Señala el campo preciso antes de construir una petición o interpretar un error de red. */
export function problemaDeSerie(serie: SerieEditable, ejercicio: EjercicioEditable): string | null {
  const peso = serie.peso.trim()
  const conPeso = ejercicio.tipoCarga !== "sinCarga" && !ejercicio.calibrar
  if (
    conPeso &&
    peso &&
    (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(peso) || Number(peso.replace(",", ".")) > 1000)
  )
    return "Revisa los kilos"
  if (!serie.objetivo.trim()) return "Falta el objetivo"
  if (
    !/^\d+$/.test(serie.objetivo.trim()) ||
    !SeriePrescritaSchema.safeParse(convertirSerie(serie, ejercicio)).success
  )
    return "Revisa el objetivo"
  return null
}

export function revisarEjercicio(ejercicio: EjercicioEditable): string | null {
  for (const [indice, serie] of ejercicio.series.entries()) {
    const problema = problemaDeSerie(serie, ejercicio)
    if (problema) return problema + " · serie " + (indice + 1)
  }
  return null
}

export function revisarSesiones(sesiones: readonly SesionEditable[]): string | null {
  for (const [i, sesion] of sesiones.entries()) {
    const titulo = "Sesión " + (i + 1)
    if (!sesion.nombre.trim()) return titulo + " · Escribe el nombre de la sesión."
    if (!sesion.ejercicios.length) return titulo + " · Añade al menos un ejercicio."
    for (const ejercicio of sesion.ejercicios) {
      const problema = revisarEjercicio(ejercicio)
      if (problema) return titulo + " · " + ejercicio.nombre + " · " + problema + "."
    }
  }
  return null
}

export function resumenDeEjercicio(ejercicio: EjercicioEditable): string {
  const primera = ejercicio.series[0]
  if (!primera) return "Sin series"
  const total = ejercicio.series.length
  const varias = ejercicio.series.some(
    (serie) =>
      serie.objetivo !== primera.objetivo ||
      serie.tipoMedicion !== primera.tipoMedicion ||
      serie.repeticionesMax !== primera.repeticionesMax,
  )
  const mismoPeso = ejercicio.series.every((serie) => serie.peso === primera.peso)
  const unidad = unidadCorta(primera.tipoMedicion)
  const rango =
    primera.repeticionesMax && primera.repeticionesMax > Number(primera.objetivo)
      ? "–" + primera.repeticionesMax
      : ""
  const cantidad = varias
    ? total + " series distintas"
    : total + " × " + (primera.objetivo || "…") + rango + " " + unidad
  const peso =
    ejercicio.tipoCarga === "sinCarga"
      ? "Sin carga"
      : ejercicio.calibrar
        ? "Calibrar"
        : !mismoPeso
          ? "Carga variable"
          : primera.peso && primera.peso.replace(".", ",") + " kg"
  return [cantidad, peso, textoRir(ejercicio.rir)].filter(Boolean).join(" · ")
}
