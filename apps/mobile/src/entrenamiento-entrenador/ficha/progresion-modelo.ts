import {
  estimar1RM,
  mejorSerieDeSemana,
  mejorSerieDeSesion,
  type EjercicioPrescrito,
  type ListadoResultados,
  type ProgresionFuerza,
  type SerieRegistrada,
  type SerieRegistradaRepeticiones,
  type SesionDeProgresion,
} from "@alpha-omega/shared"
import { lunesDeSemana } from "../../entrenamiento/fechas"
import { objetivoDeSerie, textoRir } from "../../entrenamiento/sesion/modelo"

type Envio = ListadoResultados["resultados"][number]
/** Las fichas completas y el detalle abreviado usan la misma agrupación de series. */
export type EntradaHistorial = {
  agenda: Pick<Envio["agenda"], "fechaActual">
  resultado: Pick<Envio["resultado"], "sesionId" | "enviadoEn" | "series"> & {
    prescripcion: Pick<Envio["resultado"]["prescripcion"], "ejercicios">
  }
}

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

/** La revisión navega por el ID prescrito. Si un mismo ejercicio se repite,
 * la mejor serie identifica el bloque. Para tiempo o distancia prima el primero hecho. */
export function prescritoDeSesion(sesion: SesionDelEjercicio): string {
  const mejor = mejorSerieDeSesion(sesion.series) ?? sesion.series.find((s) => s.hecha)
  if (!mejor) return sesion.ejercicio.id
  return (
    sesion.partes?.find((p) => p.series.some((s) => s.serieId === mejor.serieId))?.ejercicio.id ??
    sesion.ejercicio.id
  )
}

export function esEjercicioDeProgresion(
  resultados: EntradaHistorial[],
  ejercicioId: string,
): boolean {
  const prescritos = resultados.flatMap(({ resultado }) =>
    resultado.prescripcion.ejercicios.filter((e) => e.ejercicioId === ejercicioId),
  )
  return !prescritos.length || prescritos.some((e) => (e.seccion ?? "principal") === "principal")
}

export function historialDelEjercicio(
  resultados: EntradaHistorial[],
  ejercicioId: string,
): SesionDelEjercicio[] {
  return indexarHistorial(resultados, new Set([ejercicioId])).get(ejercicioId) ?? []
}

/** Una sola visita por sesión y por serie, sea una ficha o la revisión de 40 ejercicios. */
export function indexarHistorial(
  resultados: EntradaHistorial[],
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
  // Un nulo explícito también pertenece a esta marca. Solo el formato
  // anterior, sin el campo, necesita buscar por fecha, kilos y repeticiones.
  if (semana.serie.rir !== undefined || historial.some((s) => s.series.includes(semana.serie)))
    return semana.serie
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
        ...(p.rir !== undefined ? { rir: p.rir } : {}),
      },
    ],
  }))
  sesiones.push(...historial)
  const porSemana = new Map<string, SesionDeProgresion[]>()
  for (const sesion of sesiones) {
    const lunes = lunesDeSemana(sesion.fecha)
    const grupo = porSemana.get(lunes)
    if (grupo) grupo.push(sesion)
    else porSemana.set(lunes, [sesion])
  }
  return [...porSemana.keys()].sort().flatMap((semana) => {
    const grupo = porSemana.get(semana)!
    const serie = mejorSerieDeSemana(grupo, semana)
    const sesion = serie && grupo.find((s) => s.series.includes(serie))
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
