import {
  estimar1RM,
  mejorSerieDeSemana,
  type EjercicioPrescrito,
  type ListadoResultados,
  type ProgresionFuerza,
  type SerieRegistrada,
  type SerieRegistradaRepeticiones,
  type SesionDeProgresion,
} from "@alpha-omega/shared"
import { lunesDeSemana } from "../../entrenamiento/fechas"
import { objetivoDeSerie, textoRir } from "../../entrenamiento/sesion/modelo"

export type SesionDelEjercicio = {
  sesionId: string
  fecha: string
  enviadoEn: string
  ejercicio: EjercicioPrescrito
  series: SerieRegistrada[]
  rirPorSerie: Record<string, EjercicioPrescrito["rir"]>
  /** Distingue varias apariciones sin romper la estadística conjunta de la sesión. */
  partes?: { ejercicio: EjercicioPrescrito; series: SerieRegistrada[] }[]
}

export function esEjercicioDeProgresion(
  resultados: ListadoResultados["resultados"],
  ejercicioId: string,
): boolean {
  const prescritos = resultados.flatMap(({ resultado }) =>
    resultado.prescripcion.ejercicios.filter((e) => e.ejercicioId === ejercicioId),
  )
  return !prescritos.length || prescritos.some((e) => (e.seccion ?? "principal") === "principal")
}

export function historialDelEjercicio(
  resultados: ListadoResultados["resultados"],
  ejercicioId: string,
): SesionDelEjercicio[] {
  return indexarHistorial(resultados, new Set([ejercicioId])).get(ejercicioId) ?? []
}

/** Una sola visita por sesión y por serie, sea una ficha o la revisión de 40 ejercicios. */
export function indexarHistorial(
  resultados: ListadoResultados["resultados"],
  incluir: ReadonlySet<string>,
): Map<string, SesionDelEjercicio[]> {
  const indice = new Map<string, SesionDelEjercicio[]>()
  if (!incluir.size) return indice
  const ordenadas = [...resultados].sort(
    (a, b) =>
      b.agenda.fechaActual.localeCompare(a.agenda.fechaActual) ||
      b.resultado.enviadoEn.localeCompare(a.resultado.enviadoEn) ||
      b.resultado.sesionId.localeCompare(a.resultado.sesionId),
  )
  for (const { agenda, resultado } of ordenadas) {
    const ejercicios = resultado.prescripcion.ejercicios.filter(
      (e) => incluir.has(e.ejercicioId) && (e.seccion ?? "principal") === "principal",
    )
    if (!ejercicios.length) continue
    const hechas = new Map(resultado.series.map((s) => [s.serieId, s]))
    const juntas = new Map<string, SesionDelEjercicio>()
    for (const ejercicio of ejercicios) {
      const id = ejercicio.ejercicioId
      let sesion = juntas.get(id)
      if (!sesion) {
        sesion = {
          sesionId: resultado.sesionId,
          fecha: agenda.fechaActual,
          enviadoEn: resultado.enviadoEn,
          ejercicio,
          rirPorSerie: {},
          series: [],
          partes: [],
        }
        juntas.set(id, sesion)
        const lista = indice.get(id) ?? []
        lista.push(sesion)
        indice.set(id, lista)
      }
      const series = ejercicio.series.map((prescrita): SerieRegistrada => {
        const serie = hechas.get(prescrita.id)
        return serie?.hecha
          ? { ...serie.valores, serieId: serie.serieId, hecha: true }
          : {
              ...prescrita,
              serieId: prescrita.id,
              hecha: false,
              ...(serie?.omitida && { omitida: true }),
            }
      })
      for (const serie of series) sesion.rirPorSerie[serie.serieId] = ejercicio.rir
      sesion.series.push(...series)
      sesion.partes!.push({ ejercicio, series })
    }
  }
  return indice
}

export type SemanaDeFuerza = {
  semana: string
  fecha: string
  serie: SerieRegistradaRepeticiones
  estimado: number
}

export function conRirDelHistorial(
  semana: SemanaDeFuerza | undefined,
  historial: SesionDelEjercicio[],
): SerieRegistradaRepeticiones | null {
  if (!semana) return null
  if (historial.some((s) => s.series.includes(semana.serie))) return semana.serie
  const encontrada = mejorSerieDeSemana(
    historial
      .filter((s) => s.fecha === semana.fecha)
      .map((s) => ({
        ...s,
        series: s.series.filter(
          (serie) =>
            serie.tipoMedicion === "repeticiones" &&
            serie.pesoKg === semana.serie.pesoKg &&
            serie.repeticiones === semana.serie.repeticiones,
        ),
      })),
    semana.semana,
  )
  return encontrada ?? semana.serie
}

export function semanasDeFuerza(
  puntos: ProgresionFuerza["ejercicios"][number]["puntos"],
  historial: SesionDelEjercicio[] = [],
): SemanaDeFuerza[] {
  const sesiones: SesionDeProgresion[] = puntos.map((p, i) => ({
    fecha: p.fecha,
    series: [
      {
        serieId: String(i),
        tipoMedicion: "repeticiones" as const,
        hecha: true,
        pesoKg: p.pesoKg,
        repeticiones: p.repeticiones,
      },
    ],
  }))
  sesiones.push(...historial)
  return [...new Set(sesiones.map((p) => lunesDeSemana(p.fecha)))].sort().flatMap((semana) => {
    const serie = mejorSerieDeSemana(sesiones, semana)
    const sesion = serie && sesiones.find((s) => s.series.includes(serie))
    return sesion && serie
      ? [{ semana, fecha: sesion.fecha, serie, estimado: estimar1RM(serie)! }]
      : []
  })
}

export function pautaDelEjercicio(e: EjercicioPrescrito): string {
  return [
    `${e.series.length} × ${[...new Set(e.series.map(objetivoDeSerie))].join(" / ")}`,
    textoRir(e.rir),
  ]
    .filter(Boolean)
    .join(" · ")
}

export function serieLegible(serie: SerieRegistrada, incluirKg = false): string {
  if (!serie.hecha) return serie.omitida ? "Omitida" : "Sin hacer"
  const cantidad =
    serie.tipoMedicion === "repeticiones"
      ? serie.repeticiones
      : serie.tipoMedicion === "tiempo"
        ? `${serie.segundos} s`
        : `${serie.metros} m`
  return `${serie.pesoKg === null ? "" : `${decimal(serie.pesoKg)}${incluirKg ? " kg" : ""} × `}${cantidad}`
}

export const decimal = (n: number): string => String(n).replace(".", ",")
