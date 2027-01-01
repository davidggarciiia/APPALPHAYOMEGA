import type {
  AjustesDeFase,
  Checkin,
  EjercicioPrescrito,
  Prescripcion,
  ResultadoEntrenamiento,
  SeccionDeSesion,
} from "@alpha-omega/shared"
import { desdePrescripcion, serieDeRirFinal } from "../registro-modelo"
import { faseEspecial, type Historial } from "../historial-ejercicio"
import type { PropuestaDeRegistro } from "../apoyo-registro"
import { personalParaLaProxima, type SerieDeHistorial } from "./progreso-personal"
import { decimal, type SerieReal } from "./campos-serie"
import { propuestaParaLaProxima } from "./propuesta-carga"
import type {
  EdicionRegistro,
  EjercicioConDistancia,
  PrescripcionConDistancia,
  SerieConDistancia,
} from "../registro-modelo"

const numero = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 })

/** «67,5 kg». */
export function kg(valor: number): string {
  return `${numero.format(valor)} kg`
}

/**
 * Segundos de descanso a partir de lo que escribió el entrenador. Se toma el
 * primer número del rango: «2–3 min» → 120, «90–120 s» → 90, «1:30» → 90.
 * Sin unidad, los valores menores de diez son minutos; el resto, segundos.
 */
export function segundosDeDescanso(texto: string | undefined): number | null {
  if (!texto) return null
  const pauta = texto
    .trim()
    .toLowerCase()
    .replace(/^descanso:?\s*/, "")
    .replace(/[’′]/g, "'")
    .replace(/''|[″”]/g, '"')
  const reloj = pauta.match(/^(\d+):(\d{2})$/)
  const mixto = pauta.match(
    /^(\d+)\s*(?:min(?:utos?)?\.?|')\s*(?:y\s*)?(\d+)\s*(?:s|seg(?:undos?)?\.?|")?$/,
  )
  const compuesto = reloj ?? mixto
  if (compuesto) {
    const segundos = Number(compuesto[2])
    if (segundos >= 60) return null
    return validarSegundos(Number(compuesto[1]) * 60 + segundos)
  }
  // Para los intervalos se conserva el extremo inferior, como en «90–120 s».
  const simple = pauta.match(
    /^(\d+(?:[.,]\d+)?)(?:\s*(?:[–—-]|a)\s*\d+(?:[.,]\d+)?)?\s*(min(?:utos?)?\.?|seg(?:undos?)?\.?|s|'|")?(?:\s+entre (?:series|vueltas|ejercicios))?$/,
  )
  if (!simple) return null
  const valor = Number(simple[1]!.replace(",", "."))
  const unidad = simple[2]
  const minutos = unidad ? unidad.startsWith("min") || unidad === "'" : valor < 10
  return validarSegundos(Math.round(minutos ? valor * 60 : valor))
}

/** El tiempo del animador se expresa en milisegundos con signo de 32 bits. */
function validarSegundos(segundos: number): number | null {
  return segundos > 0 && segundos * 1000 <= 2_147_483_647 ? segundos : null
}

/** «34:12» o, pasada la hora, «1:02:05». */
export function reloj(segundos: number): string {
  const total = Math.max(0, Math.floor(segundos))
  const horas = Math.floor(total / 3600)
  const minutos = Math.floor((total % 3600) / 60)
  const resto = String(total % 60).padStart(2, "0")
  return horas > 0 ? `${horas}:${String(minutos).padStart(2, "0")}:${resto}` : `${minutos}:${resto}`
}

/** «1 h 38 min» o «45 min». */
export function duracionLegible(desde: string, hasta: Date): string {
  const minutos = Math.max(0, Math.round((hasta.getTime() - new Date(desde).getTime()) / 60000))
  const horas = Math.floor(minutos / 60)
  return horas > 0 ? `${horas} h ${minutos % 60} min` : `${minutos} min`
}

export function textoRir(rir: EjercicioPrescrito["rir"]): string | null {
  if (rir === undefined) return null
  return rir.min === rir.max ? `RIR ${rir.min}` : `RIR ${rir.min}–${rir.max}`
}

/** El objetivo en su unidad: «8–10», «30 s» o «20 m». */
export function objetivoDeSerie(serie: SerieConDistancia): string {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return serie.repeticionesMax !== undefined && serie.repeticionesMax !== serie.repeticiones
        ? `${serie.repeticiones}–${serie.repeticionesMax}`
        : String(serie.repeticiones)
    case "tiempo":
      return `${serie.segundos} s`
    case "distancia":
      return `${serie.metros} m`
  }
}

/** El tope de la doble progresión en la unidad de la serie; nunca se convierte. */
function topeDeSerie(serie: SerieConDistancia): number {
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return serie.repeticionesMax ?? serie.repeticiones
    case "tiempo":
      return serie.segundos
    case "distancia":
      return serie.metros
  }
}

/** «4 × 6 · RIR 3 · 2–3 min», como bajo el nombre del ejercicio en el diseño. */
export function resumenPrescrito(ejercicio: EjercicioConDistancia): string {
  const objetivos = [...new Set(ejercicio.series.map(objetivoDeSerie))]
  return [
    `${ejercicio.series.length} × ${objetivos.join(" / ")}`,
    textoRir(ejercicio.rir),
    ejercicio.descanso,
  ]
    .filter(Boolean)
    .join(" · ")
}

export const TITULOS_DE_SECCION = {
  calentamiento: "Calentamiento",
  principal: "Principal",
  circuito: "Circuito",
  final: "Final",
} as const satisfies Record<SeccionDeSesion, string>

/** El circuito usa el nombre que le dio el entrenador («Core»); el resto, el de su parte. */
export function tituloDeSeccion(
  seccion: SeccionDeSesion,
  circuito: Prescripcion["circuito"],
): string {
  return seccion === "circuito"
    ? (circuito?.nombre ?? TITULOS_DE_SECCION.circuito)
    : TITULOS_DE_SECCION[seccion]
}

/** «3 vueltas · descanso 1 min»; nada si la sesión no define el circuito. */
export function detalleDeCircuito(circuito: Prescripcion["circuito"]): string | null {
  if (!circuito) return null
  return [
    `${circuito.vueltas} ${circuito.vueltas === 1 ? "vuelta" : "vueltas"}`,
    circuito.descanso ? `descanso ${circuito.descanso}` : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

export type Seccion = { seccion: SeccionDeSesion; ejercicios: EjercicioPrescrito[] }

const ORDEN: SeccionDeSesion[] = ["calentamiento", "principal", "circuito", "final"]

/** La sesión por partes, en el orden en que se hacen. Sin parte: principal. */
export function porSecciones(prescripcion: Prescripcion): Seccion[] {
  return ORDEN.map((seccion) => ({
    seccion,
    ejercicios: prescripcion.ejercicios.filter((e) => (e.seccion ?? "principal") === seccion),
  })).filter((grupo) => grupo.ejercicios.length > 0)
}

/** Las series que cuenta el progreso («9 de 20 series»): las de la parte principal. */
export function seriesDeTrabajo(prescripcion: Prescripcion): string[] {
  return prescripcion.ejercicios
    .filter((e) => (e.seccion ?? "principal") === "principal")
    .flatMap((e) => e.series.map((s) => s.id))
}

/** El recorrido conserva el orden de calentamiento, principal, circuito y vuelta a la calma. */
export function ejerciciosOrdenados(prescripcion: Prescripcion): EjercicioPrescrito[] {
  return porSecciones(prescripcion).flatMap((grupo) => grupo.ejercicios)
}

/** La primera serie pendiente; una omisión explícita permite seguir adelante. */
export function serieEnCurso(prescripcion: Prescripcion, edicion: EdicionRegistro): string | null {
  const cerradas = new Set(edicion.series.filter((s) => s.hecha || s.omitida).map((s) => s.serieId))
  return (
    ejerciciosOrdenados(prescripcion)
      .flatMap((e) => e.series.map((s) => s.id))
      .find((id) => !cerradas.has(id)) ?? null
  )
}

export function ejercicioEnCurso(
  prescripcion: Prescripcion,
  edicion: EdicionRegistro,
): EjercicioPrescrito | null {
  const serie = serieEnCurso(prescripcion, edicion)
  return ejerciciosOrdenados(prescripcion).find((e) => e.series.some((s) => s.id === serie)) ?? null
}

/** Retiene el ejercicio resuelto para que el RIR final opcional no desaparezca al avanzar. */
export function ejercicioParaRirFinal(
  prescripcion: Prescripcion,
  edicion: EdicionRegistro,
  serieId: string,
): string | null {
  const ejercicio = prescripcion.ejercicios.find((e) => e.series.some((s) => s.id === serieId))
  if (ejercicio?.modoRir !== "alFinalizarEjercicio") return null
  const porId = new Map(edicion.series.map((s) => [s.serieId, s]))
  return serieDeRirFinal(ejercicio, porId) ? ejercicio.id : null
}

export function estadoDeEjercicio(
  ejercicio: EjercicioPrescrito,
  edicion: EdicionRegistro,
): "pendiente" | "enCurso" | "hecho" | "omitido" | "mixto" {
  const reales = ejercicio.series.map((s) => edicion.series.find((r) => r.serieId === s.id))
  const hechas = reales.filter((r) => r?.hecha).length
  const omitidas = reales.filter((r) => r?.omitida).length
  if (hechas === reales.length) return "hecho"
  if (omitidas === reales.length) return "omitido"
  if (hechas + omitidas === reales.length) return "mixto"
  return hechas + omitidas > 0 ? "enCurso" : "pendiente"
}

/** Agrupa solo tramos consecutivos para que se lean en el orden de la sesión. */
export function pesosLegibles(propuesta: PropuestaDeRegistro): string | null {
  if (!("series" in propuesta) || propuesta.pesoKg !== null) return null
  const tramos: { inicio: number; fin: number; peso: number }[] = []
  for (const { numero, pesoKg } of propuesta.series) {
    if (pesoKg === null) return null
    const previo = tramos.at(-1)
    if (previo && previo.peso === pesoKg) previo.fin = numero
    else tramos.push({ inicio: numero, fin: numero, peso: pesoKg })
  }
  if (tramos.length < 2) return null
  return tramos
    .map(({ inicio, fin, peso }) => {
      const series =
        inicio === fin
          ? inicio + ".ª"
          : inicio + ".ª" + (fin === inicio + 1 ? " y " : " a ") + fin + ".ª"
      return series + ": " + decimal(peso) + " kg"
    })
    .join(" · ")
}

export type ContextoDeProgreso = {
  hoy: string
  historial: Historial
  checkin?: Checkin | null
}

export function propuestaSiguiente(
  ejercicio: EjercicioPrescrito,
  registros: ReadonlyMap<string, SerieReal>,
  ajustes?: AjustesDeFase,
  contexto?: ContextoDeProgreso,
): PropuestaDeRegistro | null {
  const historial = contexto?.historial.get(ejercicio.ejercicioId)
  if (!contexto || !historial?.length) return propuestaParaLaProxima(ejercicio, registros, ajustes)
  const series: SerieDeHistorial[] = []
  for (const [i, pauta] of ejercicio.series.entries()) {
    const real = registros.get(pauta.id)
    if (pauta.tipoMedicion !== "repeticiones" || !real?.hecha || real.omitida || !real.valor.trim())
      continue
    const pesoKg = real.peso.trim() ? Number(real.peso.replace(",", ".")) : pauta.pesoKg
    series.push({ numero: i + 1, pesoKg, reps: Number(real.valor), rir: real.rir ?? null })
  }
  if (!series.length) return null
  const { hoy, checkin } = contexto
  return personalParaLaProxima({
    ejercicio,
    hoy,
    ajustes,
    historial: [
      ...historial,
      { fecha: hoy, prescrito: ejercicio, series, checkin, especial: faseEspecial(ajustes) },
    ],
  })
}

export type ProximaVez = {
  ejercicioId: string
  nombre: string
  texto: string
  tipo: "sube" | "baja" | "igual" | "revision" | "referencia"
}

/**
 * «La próxima vez», con la doble progresión de la guía: se sube la carga cuando
 * todas las series llegan al tope del rango sin apurar más que el RIR objetivo;
 * con RIR 1 o 0 no se sube; una molestia deja el ejercicio en revisión. Segundos
 * y metros se comparan con su propio objetivo, nunca como repeticiones.
 */
export function proximaVez(
  prescripcion: PrescripcionConDistancia,
  registro: EdicionRegistro | ResultadoEntrenamiento,
  conMolestia: ReadonlySet<string>,
  contexto?: ContextoDeProgreso,
): ProximaVez[] {
  // Tras el envío solo cuentan las marcas confirmadas. La conversión de unidades es la del registro.
  const edicion =
    "sesionId" in registro
      ? desdePrescripcion(prescripcion, {
          notas: registro.notas,
          series: registro.series.flatMap((s) =>
            s.hecha ? [{ serieId: s.serieId, hecha: true, ...s.valores }] : [],
          ),
        })
      : registro
  const reales = new Map(edicion.series.map((s) => [s.serieId, s]))
  const lectura = (texto: string): number | null =>
    texto.trim() === "" ? null : Number(texto.replace(",", "."))
  return prescripcion.ejercicios
    .filter((e) => (e.seccion ?? "principal") === "principal")
    .flatMap((ejercicio): ProximaVez[] => {
      const base = { ejercicioId: ejercicio.id, nombre: ejercicio.nombre }
      if (conMolestia.has(ejercicio.id))
        return [{ ...base, texto: "En revisión", tipo: "revision" }]
      const hechas = ejercicio.series.flatMap((serie) => {
        const real = reales.get(serie.id)
        return real?.hecha ? [{ serie, real }] : []
      })
      if (hechas.length === 0) return []
      // La misma regla que ve el cliente; lo de abajo cubre tiempo, distancia y sin carga.
      if (contexto) {
        const propuesta = propuestaSiguiente(
          ejercicio,
          reales,
          prescripcion.fase?.ajustes,
          contexto,
        )
        if (!propuesta) return []
        return [
          {
            ...base,
            texto: pesosLegibles(propuesta) ?? propuesta.titulo.replace(/^La próxima vez, /, ""),
            tipo: propuesta.tipo,
          },
        ]
      }
      const propuesta =
        ejercicio.tipoCarga === "sinCarga" ? null : propuestaParaLaProxima(ejercicio, reales)
      if (propuesta?.pesoKg != null && propuesta.tipo !== "igual")
        return [
          {
            ...base,
            texto: `${propuesta.tipo === "sube" ? "Sube" : "Baja"} a ${kg(propuesta.pesoKg)}`,
            tipo: propuesta.tipo,
          },
        ]
      const cargas = hechas
        .map(({ serie, real }) => lectura(real.peso) ?? serie.pesoKg)
        .filter((c): c is number => c !== null && Number.isFinite(c))
      const carga = cargas.length === 0 ? null : Math.max(...cargas)
      if (ejercicio.calibrar && carga !== null)
        return [{ ...base, texto: `Referencia ${kg(carga)}`, tipo: "referencia" }]
      const rirMin = ejercicio.rir?.min
      const rir = (r: (typeof hechas)[number]["real"]): number | null => r.rir ?? null
      const alTope = hechas.every(({ serie, real }) => {
        const hecho = lectura(real.valor)
        return hecho !== null && hecho >= topeDeSerie(serie)
      })
      const duro = hechas.some(({ real }) => {
        const valor = rir(real)
        return valor !== null && valor <= 1
      })
      const dentroDelRir =
        rirMin === undefined ||
        hechas.every(({ real }) => {
          const valor = rir(real)
          return valor === null || valor >= rirMin
        })
      if (
        propuesta?.tipo !== "igual" &&
        hechas.length === ejercicio.series.length &&
        alTope &&
        dentroDelRir &&
        !duro
      ) {
        if (ejercicio.tipoCarga === "sinCarga")
          return [{ ...base, texto: "Revisar pauta", tipo: "revision" }]
        if (carga !== null && ejercicio.subidaKg !== undefined)
          return [{ ...base, texto: `Sube a ${kg(carga + ejercicio.subidaKg)}`, tipo: "sube" }]
        return [{ ...base, texto: "Sube la carga", tipo: "sube" }]
      }
      return [{ ...base, texto: carga === null ? "Igual" : `${kg(carga)}, igual`, tipo: "igual" }]
    })
}
