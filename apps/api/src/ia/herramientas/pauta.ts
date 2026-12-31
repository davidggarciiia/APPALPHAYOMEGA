import {
  BloqueSchema,
  EjercicioEnRutinaSchema,
  PatronRutinaSchema,
  SECCIONES_DE_SESION,
  type Bloque,
  type EjercicioEnRutina,
  type FaseDeBloque,
  type PatronRutina,
  type SeccionDeSesion,
  type SeriePrescrita,
  type SesionEnRutina,
} from "@alpha-omega/shared"
import { randomUUID } from "node:crypto"
import { z } from "zod"

import { ErrorDeHerramienta, validar, type ContextoIa } from "../herramienta.js"
import {
  resolverEjercicios,
  type EjercicioElegido,
  type Resolucion,
} from "./ejercicios-por-nombre.js"
import { DIAS, leerDia, leerRango, plegar, rango } from "./texto-entreno.js"

/**
 * Cómo se escribe una rutina hablando con la IA. Lo que devuelven `ver_plan` y `ver_rutinas`
 * tiene esta misma forma, así que se puede leer, cambiar una línea y volver a enviar.
 */

const Cantidad = {
  reps: z
    .union([z.int(), z.string()])
    .optional()
    .describe('Repeticiones: 8 o un rango "8-10". Usa solo una de reps, segundos o metros.'),
  segundos: z
    .int()
    .min(1)
    .max(86400)
    .optional()
    .describe("Duración de cada serie en segundos (planchas, cardio)."),
  metros: z
    .int()
    .min(1)
    .max(100_000)
    .optional()
    .describe("Distancia de cada serie en metros (remo, transportes)."),
  kg: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe("Kilos de cada serie. No los inventes: si no los sabes, usa `carga`."),
}

const PEDIR_RIR = {
  cada_serie: "cadaSerie",
  al_final: "alFinalizarEjercicio",
  no: "desactivado",
} as const

export const EjercicioEscrito = z.strictObject({
  ejercicio: z
    .string()
    .min(1)
    .describe(
      "Nombre del ejercicio como sale en buscar_ejercicios (las tildes dan igual) o su id.",
    ),
  seccion: z
    .enum(SECCIONES_DE_SESION)
    .default("principal")
    .describe(
      "Parte de la sesión: calentamiento, principal, circuito o final (vuelta a la calma).",
    ),
  series: z
    .int()
    .min(1)
    .max(30)
    .optional()
    .describe(
      "Número de series, de 1 a 30. Obligatorio en la parte principal; en calentamiento y final es 1. En el circuito no lo pongas: son las vueltas.",
    ),
  ...Cantidad,
  detalle_series: z
    .array(z.strictObject(Cantidad))
    .min(1)
    .max(30)
    .optional()
    .describe(
      "Solo si las series son distintas entre sí (pirámide, serie pesada y descargas): una entrada por serie, en orden, en lugar de series/reps/kg.",
    ),
  carga: z
    .enum(["calibrar", "libre", "sin_peso"])
    .optional()
    .describe(
      "Solo si no hay kg. calibrar: el cliente busca su carga las primeras sesiones. libre: lleva peso, sin kilos fijados. sin_peso: peso corporal, no se le piden kilos.",
    ),
  rir: z
    .union([z.int(), z.string()])
    .optional()
    .describe('Repeticiones en reserva objetivo, de 0 a 5: 2 o "2-3".'),
  pedir_rir: z
    .enum(["cada_serie", "al_final", "no"])
    .optional()
    .describe("Cuándo se le pregunta el RIR al cliente. Por defecto, en cada serie."),
  descanso: z
    .string()
    .max(30)
    .optional()
    .describe('Descanso entre series, como texto: "90 s", "2 min".'),
  compuesto: z
    .boolean()
    .optional()
    .describe(
      "true en los básicos (sentadilla, press, peso muerto…): las fases del bloque no les quitan series y usan su propio RIR.",
    ),
  subida_kg: z
    .number()
    .positive()
    .max(50)
    .optional()
    .describe("Cuánto subir la carga cuando toca, en kg: 2.5."),
  dosis: z
    .string()
    .max(60)
    .optional()
    .describe('Cómo se hace en calentamiento o final, en corto: "1×8 por lado".'),
  nota: z
    .string()
    .max(300)
    .optional()
    .describe("Indicación breve que verá el cliente (300 caracteres)."),
  indicaciones: z.string().max(2000).optional().describe("Explicación larga, si hace falta."),
  alternativas: z
    .array(z.string().max(80))
    .max(5)
    .optional()
    .describe("Hasta 5 ejercicios alternativos que verá el cliente, como texto."),
})
export type EjercicioEscrito = z.input<typeof EjercicioEscrito>

export const SesionEscrita = z.strictObject({
  dia: z
    .union([z.int(), z.string()])
    .describe('Día de la semana: "lunes"… "domingo", o 1 (lunes) a 7 (domingo).'),
  nombre: z.string().min(1).max(120).describe('Nombre de la sesión: "Torso A", "Pierna · fuerza".'),
  duracion: z.string().max(30).optional().describe('Duración estimada, como texto: "60-70 min".'),
  nota: z.string().max(300).optional().describe("Nota para el cliente sobre toda la sesión."),
  partes: z
    .strictObject({
      calentamiento: z.string().max(20).optional().describe("Minutos de calentamiento."),
      fuerza: z.string().max(20).optional().describe("Minutos de la parte principal."),
      cardio: z.string().max(20).optional().describe("Minutos de cardio."),
      calma: z.string().max(20).optional().describe("Minutos de vuelta a la calma."),
    })
    .optional()
    .describe('Minutos de cada parte, como texto: { calentamiento: "8-10" }.'),
  circuito: z
    .strictObject({
      vueltas: z.int().min(1).max(10).describe("De 1 a 10."),
      nombre: z.string().max(30).optional().describe("Cómo se llama el circuito."),
      descanso: z.string().max(30).optional().describe("Descanso entre vueltas."),
    })
    .optional()
    .describe("Obligatorio si algún ejercicio va en la sección circuito."),
  ejercicios: z.array(EjercicioEscrito).min(1).max(40).describe("En el orden en que se hacen."),
})
export type SesionEscrita = z.input<typeof SesionEscrita>

export const SesionesEscritas = z.array(SesionEscrita).min(1).max(14)

// ─── De lo escrito al contrato ───

/** Lo que se va encontrando al leer, para decirlo todo en un solo mensaje. */
export type Hallazgos = { problemas: string[]; avisos: string[] }

export const QUEDA_SIN_PESO =
  "queda como peso corporal y no se le pedirán kilos. Si lleva peso, indica sus kg"

const CON_MATERIAL =
  /\b(?:barra(?! fija)|mancuernas?|poleas?|maquina|kettlebells?|multipower|discos?|prensa|lastre|contractora|landmine|smith|hack|trineo|balon|cable|con peso)\b/

type Medida = Pick<z.output<typeof EjercicioEscrito>, "reps" | "segundos" | "metros" | "kg">

function serieDe(medida: Medida, pesoKg: number | null): SeriePrescrita | string {
  const dadas = [medida.reps, medida.segundos, medida.metros].filter((v) => v !== undefined)
  if (dadas.length !== 1) return "indica reps, segundos o metros (solo una de las tres)"
  const id = randomUUID()
  if (medida.segundos !== undefined)
    return { id, tipoMedicion: "tiempo", pesoKg, segundos: medida.segundos }
  if (medida.metros !== undefined)
    return { id, tipoMedicion: "distancia", pesoKg, metros: medida.metros }
  const reps = leerRango(medida.reps!)
  if (!reps) return `no entiendo las repeticiones «${medida.reps}»: escribe 8 o "8-10"`
  return {
    id,
    tipoMedicion: "repeticiones",
    pesoKg,
    repeticiones: reps.min,
    ...(reps.max > reps.min && { repeticionesMax: reps.max }),
  }
}

type Carga = Pick<EjercicioEnRutina, "tipoCarga" | "calibrar">

/** Sin kilos ni aviso de la IA se decide por el nombre: si lleva material, los apunta el cliente. */
export function cargaPorNombre(nombre: string, seccion: SeccionDeSesion): Carga {
  if (seccion === "calentamiento" || seccion === "final" || !CON_MATERIAL.test(plegar(nombre)))
    return { tipoCarga: "sinCarga" }
  return { tipoCarga: "conCargaExterna", ...(seccion === "principal" && { calibrar: true }) }
}

function modoDeRir(
  escrito: Pick<EjercicioEscrito, "rir" | "pedir_rir">,
  seccion: SeccionDeSesion,
  series: readonly SeriePrescrita[],
): NonNullable<EjercicioEnRutina["modoRir"]> {
  if (escrito.pedir_rir) return PEDIR_RIR[escrito.pedir_rir]
  const deFuerza = seccion === "principal" && series[0]?.tipoMedicion === "repeticiones"
  return escrito.rir !== undefined || deFuerza ? "cadaSerie" : "desactivado"
}

function cargaDe(
  { kg, carga, detalle_series }: z.output<typeof EjercicioEscrito>,
  nombre: string,
  seccion: SeccionDeSesion,
): Carga {
  const kilos = [kg, ...(detalle_series ?? []).map((s) => s.kg)].filter((v) => v !== undefined)
  if (kilos.some((v) => v > 0) || carga === "libre") return { tipoCarga: "conCargaExterna" }
  if (carga === "calibrar") return { tipoCarga: "conCargaExterna", calibrar: true }
  if (carga === "sin_peso" || kilos.length > 0) return { tipoCarga: "sinCarga" }
  return cargaPorNombre(nombre, seccion)
}

/** Un ejercicio escrito por la IA, ya con el del catálogo. Nulo si algo no se entiende. */
export function convertirEjercicio(
  escrito: z.output<typeof EjercicioEscrito>,
  { id: ejercicioId, nombre }: EjercicioElegido,
  vueltas: number | undefined,
  hallazgos: Hallazgos,
): EjercicioEnRutina | null {
  const { seccion, detalle_series: detalle } = escrito
  const antes = hallazgos.problemas.length
  const falla = (texto: string): void => void hallazgos.problemas.push(`${nombre}: ${texto}`)

  const escritas = [escrito, ...(detalle ?? [])]
  const conKilos = escritas.some((s) => (s.kg ?? 0) > 0)
  if (conKilos && escrito.carga)
    falla(`tiene kg y también carga "${escrito.carga}"; deja solo una de las dos`)
  const carga = cargaDe(escrito, nombre, seccion)
  // Lo decidido solo por el nombre se dice: «Elevación de gemelos de pie» puede llevar peso o no.
  const porElNombre = !escrito.carga && escritas.every((s) => s.kg === undefined)
  if (porElNombre && carga.tipoCarga === "conCargaExterna")
    hallazgos.avisos.push(
      `${nombre}: sin kilos indicados, ${carga.calibrar ? "el cliente buscará su carga (calibrar)" : "el cliente apuntará los suyos"}.`,
    )
  else if (
    porElNombre &&
    (seccion === "principal" || seccion === "circuito") &&
    escritas.some((s) => s.reps !== undefined)
  )
    hallazgos.avisos.push(`${nombre}: ${QUEDA_SIN_PESO} o carga "calibrar".`)

  let cantidad = escrito.series ?? detalle?.length ?? 1
  if (seccion === "circuito" && cantidad === 1 && !detalle) cantidad = vueltas ?? 1
  if (seccion === "principal" && escrito.series === undefined && !detalle)
    falla("falta el número de series")
  if (detalle && cantidad !== detalle.length)
    falla(`dice ${cantidad} series, pero detalle_series trae ${detalle.length}`)
  const medidas: Medida[] = detalle ?? Array.from({ length: cantidad }, () => escrito)
  const series: SeriePrescrita[] = []
  for (const medida of medidas) {
    const kg = medida.kg ?? escrito.kg ?? null
    const serie = serieDe(medida, carga.tipoCarga === "sinCarga" ? null : kg)
    if (typeof serie === "string") {
      falla(serie)
      break
    }
    series.push(serie)
  }

  const rir = escrito.rir === undefined ? undefined : leerRango(escrito.rir)
  if (rir === null || (rir && rir.max > 5)) falla('el RIR va de 0 a 5, como 2 o "2-3"')
  if (hallazgos.problemas.length > antes) return null

  const convertido = EjercicioEnRutinaSchema.safeParse({
    id: randomUUID(),
    ejercicioId,
    indicaciones: escrito.indicaciones?.trim() || null,
    ...(seccion !== "principal" && { seccion }),
    ...(rir && { rir }),
    modoRir: modoDeRir(escrito, seccion, series),
    ...carga,
    ...(escrito.descanso && { descanso: escrito.descanso }),
    ...(escrito.dosis && { dosis: escrito.dosis }),
    ...(escrito.subida_kg !== undefined &&
      carga.tipoCarga !== "sinCarga" && { subidaKg: escrito.subida_kg }),
    ...(escrito.nota && { nota: escrito.nota }),
    ...(escrito.alternativas?.length && { alternativas: escrito.alternativas }),
    ...(escrito.compuesto && { compuesto: true }),
    series,
  })
  if (convertido.success) return convertido.data
  for (const { path, message } of convertido.error.issues.slice(0, 4))
    falla(`${path.join(".")}: ${message}`)
  return null
}

/** Un solo mensaje con todo lo que hay que corregir, para que la IA lo arregle de una vez. */
export function exigirSinProblemas(problemas: readonly string[]): void {
  if (problemas.length === 0) return
  const visibles = [...new Set(problemas)]
  const lista = visibles.slice(0, 30).map((p) => `- ${p}`)
  if (visibles.length > 30) lista.push(`- y ${visibles.length - 30} más`)
  throw new ErrorDeHerramienta(
    `No se ha guardado nada. Corrige esto y vuelve a enviarlo entero:\n${lista.join("\n")}`,
  )
}

export type PatronLeido = {
  patron: PatronRutina
  /** Id del catálogo → nombre. */
  nombres: Map<string, string>
  avisos: string[]
}

export async function leerSesiones(
  contexto: ContextoIa,
  escritas: z.output<typeof SesionesEscritas>,
  propios?: Iterable<string>,
): Promise<PatronLeido> {
  const resueltos = await resolverEjercicios(
    contexto,
    escritas.flatMap((s) => s.ejercicios.map((e) => e.ejercicio)),
    propios,
  )
  return convertirSesiones(escritas, resueltos)
}

/** La parte sin red de `leerSesiones`. */
export function convertirSesiones(
  escritas: z.output<typeof SesionesEscritas>,
  resueltos: ReadonlyMap<string, Resolucion>,
): PatronLeido {
  const nombres = new Map<string, string>()
  const avisos: string[] = []
  const problemas = [...resueltos.values()].flatMap((r) => ("fallo" in r ? [r.fallo] : []))
  const sesiones: SesionEnRutina[] = []
  for (const escrita of escritas) {
    const hallazgos: Hallazgos = { problemas: [], avisos }
    const diaSemana = leerDia(escrita.dia)
    if (diaSemana === null)
      hallazgos.problemas.push(`no entiendo el día «${escrita.dia}»: escribe lunes… domingo o 1-7`)
    const deCircuito = escrita.ejercicios.filter((e) => e.seccion === "circuito")
    const vueltas =
      escrita.circuito?.vueltas ??
      (deCircuito.length > 0 ? Math.max(0, ...deCircuito.map((e) => e.series ?? 0)) : undefined)
    if (vueltas !== undefined && (vueltas < 1 || vueltas > 10))
      hallazgos.problemas.push("el circuito necesita `circuito.vueltas`, de 1 a 10")
    const ejercicios = escrita.ejercicios.flatMap((ejercicio) => {
      const resolucion = resueltos.get(ejercicio.ejercicio)
      if (!resolucion || "fallo" in resolucion) return []
      nombres.set(resolucion.ejercicio.id, resolucion.ejercicio.nombre)
      return convertirEjercicio(ejercicio, resolucion.ejercicio, vueltas, hallazgos) ?? []
    })
    problemas.push(...hallazgos.problemas.map((p) => `Sesión «${escrita.nombre}», ${p}`))
    const { nombre, duracion, nota, partes, circuito } = escrita
    sesiones.push({
      id: randomUUID(),
      nombre,
      duracion,
      nota,
      partes,
      diaSemana: diaSemana ?? 1,
      ...(deCircuito.length > 0 && { circuito: { ...circuito, vueltas: vueltas ?? 1 } }),
      ejercicios,
    })
  }
  exigirSinProblemas(problemas)
  return {
    patron: validar(PatronRutinaSchema, { sesiones }),
    nombres,
    avisos: [...new Set(avisos)],
  }
}

// ─── Del contrato a lo escrito ───

function medidaEscrita(serie: SeriePrescrita): Medida {
  const kg = serie.pesoKg === null ? {} : { kg: serie.pesoKg }
  switch (serie.tipoMedicion) {
    case "repeticiones":
      return { reps: rango(serie.repeticiones, serie.repeticionesMax), ...kg }
    case "tiempo":
      return { segundos: serie.segundos, ...kg }
    case "distancia":
      return { metros: serie.metros, ...kg }
  }
}

export function escribirEjercicio(
  e: EjercicioEnRutina,
  nombre: string,
  vueltas?: number,
): EjercicioEscrito {
  const seccion = e.seccion ?? "principal"
  const medidas = e.series.map(medidaEscrita)
  const iguales = medidas.every((m) => JSON.stringify(m) === JSON.stringify(medidas[0]))
  const rir = e.rir && rango(e.rir.min, e.rir.max)
  const sinKilos = e.series.every((s) => s.pesoKg === null)
  const porDefecto = modoDeRir({ rir }, seccion, e.series)
  const pedirRir =
    e.modoRir &&
    e.modoRir !== porDefecto &&
    (Object.keys(PEDIR_RIR) as (keyof typeof PEDIR_RIR)[]).find((k) => PEDIR_RIR[k] === e.modoRir)
  return {
    ejercicio: nombre,
    ...(seccion !== "principal" && { seccion }),
    ...(iguales
      ? {
          ...(!(seccion === "circuito" && e.series.length === vueltas) && {
            series: e.series.length,
          }),
          ...medidas[0],
        }
      : { detalle_series: medidas }),
    ...(sinKilos && {
      carga: e.calibrar
        ? ("calibrar" as const)
        : e.tipoCarga === "conCargaExterna"
          ? ("libre" as const)
          : ("sin_peso" as const),
    }),
    ...(rir && { rir }),
    ...(pedirRir && { pedir_rir: pedirRir }),
    ...(e.descanso && { descanso: e.descanso }),
    ...(e.compuesto && { compuesto: true }),
    ...(e.subidaKg !== undefined && { subida_kg: e.subidaKg }),
    ...(e.dosis && { dosis: e.dosis }),
    ...(e.nota && { nota: e.nota }),
    ...(e.indicaciones && { indicaciones: e.indicaciones }),
    ...(e.alternativas?.length && { alternativas: e.alternativas }),
  }
}

export function escribirSesiones(
  patron: PatronRutina,
  nombreDe: (ejercicioId: string) => string,
): SesionEscrita[] {
  return patron.sesiones.map(({ id: _id, diaSemana, nombre, ejercicios, ...resto }) => ({
    dia: DIAS[diaSemana - 1]!,
    nombre,
    ...resto,
    ejercicios: ejercicios.map((e) =>
      escribirEjercicio(e, nombreDe(e.ejercicioId), resto.circuito?.vueltas),
    ),
  }))
}

// ─── Bloque: objetivos, fases, otros deportes y notas ───

const FaseEscrita = z.strictObject({
  desde: z.int().min(1).max(52).describe("Primera semana de la fase (1 es la primera del plan)."),
  hasta: z.int().min(1).max(52).describe("Última semana de la fase."),
  nombre: z.string().max(40).describe('"Calibrar", "Construir", "Descarga".'),
  detalle: z.string().max(120).optional().describe("Una frase para el cliente."),
  rir_basicos: z
    .union([z.int(), z.string()])
    .optional()
    .describe("RIR de los ejercicios marcados como compuesto durante la fase."),
  rir_accesorios: z.union([z.int(), z.string()]).optional().describe("RIR de los demás."),
  series_porcentaje: z
    .number()
    .min(30)
    .max(100)
    .optional()
    .describe(
      "Series de los accesorios, de 30 a 100. En una descarga, 60. Los marcados como compuesto las conservan todas.",
    ),
  carga_porcentaje: z
    .number()
    .min(50)
    .max(110)
    .optional()
    .describe(
      "Kilos respecto a los del plan, de 50 a 110. En una descarga, 90. No afecta a los ejercicios sin kg.",
    ),
})

export const BloqueEscrito = z.strictObject({
  objetivos: z
    .array(z.string().max(120))
    .max(6)
    .optional()
    .describe("Qué se busca, hasta 6 frases cortas."),
  fases: z
    .array(FaseEscrita)
    .max(8)
    .optional()
    .describe("Hasta 8 fases. Sus porcentajes y RIR cambian la pauta de esas semanas."),
  deportes: z
    .array(
      z.strictObject({
        nombre: z.string().max(40).describe("Pádel, fútbol, correr…"),
        dias: z.array(z.union([z.int(), z.string()])).describe("Días de la semana."),
        minutos: z.int().min(1).max(600).optional().describe("Duración de cada día."),
      }),
    )
    .max(4)
    .optional()
    .describe("Otros deportes que hace el cliente, hasta 4."),
  notas: z
    .array(z.string().max(200))
    .max(10)
    .optional()
    .describe("Notas del bloque para el cliente, hasta 10."),
  pasos_diarios: z
    .int()
    .min(1000)
    .max(40_000)
    .optional()
    .describe("Objetivo de pasos al día, de 1000 a 40000."),
})
export type BloqueEscrito = z.input<typeof BloqueEscrito>

/** Los campos que no se escriben conservan los de `anterior`. */
export function leerBloque(escrito: BloqueEscrito, anterior?: Bloque | null): Bloque {
  const problemas: string[] = []
  const rirDe = (valor: string | number | undefined, fase: string) => {
    if (valor === undefined) return undefined
    const leido = leerRango(valor)
    if (!leido || leido.max > 5) problemas.push(`Fase «${fase}»: el RIR va de 0 a 5`)
    return leido ?? undefined
  }
  const fases = escrito.fases?.map((f): FaseDeBloque => {
    const rirCompuestos = rirDe(f.rir_basicos, f.nombre)
    const rirAccesorios = rirDe(f.rir_accesorios, f.nombre)
    const ajustes = {
      ...(rirCompuestos && { rirCompuestos }),
      ...(rirAccesorios && { rirAccesorios }),
      ...(f.series_porcentaje !== undefined && { factorSeries: f.series_porcentaje / 100 }),
      ...(f.carga_porcentaje !== undefined && { factorCarga: f.carga_porcentaje / 100 }),
    }
    return {
      desde: f.desde,
      hasta: f.hasta,
      nombre: f.nombre,
      detalle: f.detalle ?? null,
      ...(Object.keys(ajustes).length > 0 && { ajustes }),
    }
  })
  const deportes = escrito.deportes?.map((d) => ({
    nombre: d.nombre,
    minutos: d.minutos ?? null,
    dias: d.dias.flatMap((dia) => {
      const leido = leerDia(dia)
      if (leido === null) problemas.push(`${d.nombre}: no entiendo el día «${dia}»`)
      return leido ?? []
    }),
  }))
  exigirSinProblemas(problemas)
  const pasosDiarios = escrito.pasos_diarios ?? anterior?.pasosDiarios
  return validar(BloqueSchema, {
    objetivos: escrito.objetivos ?? anterior?.objetivos ?? [],
    fases: fases ?? anterior?.fases ?? [],
    deportes: deportes ?? anterior?.deportes ?? [],
    notas: escrito.notas ?? anterior?.notas ?? [],
    ...(pasosDiarios !== undefined && { pasosDiarios }),
  })
}

export const porcentaje = (factor: number): number => Math.round(factor * 1000) / 10

export function escribirBloque(bloque: Bloque): BloqueEscrito {
  return {
    ...(bloque.objetivos.length > 0 && { objetivos: bloque.objetivos }),
    ...(bloque.fases.length > 0 && {
      fases: bloque.fases.map(({ desde, hasta, nombre, detalle, ajustes: a }) => ({
        desde,
        hasta,
        nombre,
        ...(detalle && { detalle }),
        ...(a?.rirCompuestos && { rir_basicos: rango(a.rirCompuestos.min, a.rirCompuestos.max) }),
        ...(a?.rirAccesorios && {
          rir_accesorios: rango(a.rirAccesorios.min, a.rirAccesorios.max),
        }),
        ...(a?.factorSeries !== undefined && { series_porcentaje: porcentaje(a.factorSeries) }),
        ...(a?.factorCarga !== undefined && { carga_porcentaje: porcentaje(a.factorCarga) }),
      })),
    }),
    ...(bloque.deportes.length > 0 && {
      deportes: bloque.deportes.map(({ nombre, dias, minutos }) => ({
        nombre,
        dias: dias.map((d) => DIAS[d - 1]!),
        ...(minutos !== null && { minutos }),
      })),
    }),
    ...(bloque.notas.length > 0 && { notas: bloque.notas }),
    ...(bloque.pasosDiarios !== undefined && { pasos_diarios: bloque.pasosDiarios }),
  }
}
