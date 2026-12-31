import { randomUUID } from "node:crypto"
import {
  CalculoDeGastoSchema,
  DocumentoDietaParaGuardarSchema,
  tieneAlgunNumero,
  type Alimento,
  type Comida,
  type DocumentoDieta,
  type Macros,
  type TipoDeDia,
} from "@alpha-omega/shared"
import { z } from "zod"

import { ErrorDeHerramienta, validar } from "../herramienta.js"
import { DIAS, Hora, horaCompleta, igualar } from "./ayuda-seguimiento.js"
import { conTilde } from "./textos-seguimiento.js"

/**
 * La dieta como la escribe una persona y su paso al documento estricto de la app. Es la misma
 * forma que devuelve `ver_dieta`: lo que la IA lee es lo que puede volver a enviar.
 */

const LIMITES = { alimento: 80, cantidad: 40 } as const

const Cifra = (maximo: number, que: string) =>
  z.number().min(0).max(maximo).nullable().optional().describe(que)

export const MacrosDeEntrada = z.strictObject({
  kcal: Cifra(10_000, "Calorías"),
  proteina_g: Cifra(2000, "Proteína en gramos"),
  hidratos_g: Cifra(2000, "Hidratos en gramos"),
  grasa_g: Cifra(2000, "Grasa en gramos"),
})
type MacrosDeEntrada = z.infer<typeof MacrosDeEntrada>

const Alimentos = z
  .array(z.string())
  .min(1)
  .max(40)
  .describe(
    "Uno por elemento, como «Alimento · cantidad»: «Pan integral · 60 g», «Huevos · 2 ud», «Tomate · al gusto». Sin cantidad vale el nombre solo: «Pieza de fruta».",
  )

const OpcionDeEntrada = z.strictObject({
  titulo: z.string().describe("Nombre corto del plato: «Tostadas con pavo»"),
  grupo: z
    .string()
    .nullable()
    .optional()
    .describe("Solo si quieres agrupar opciones: «Opciones dulces», «Opciones saladas»"),
  alimentos: Alimentos,
  nota: z.string().nullable().optional().describe("Aclaración breve de preparación, si hace falta"),
  macros: MacrosDeEntrada.nullable().optional().describe("Los de esta opción, si se conocen"),
})

const ColumnaDeEntrada = z.strictObject({
  nombre: z.string().describe("«Proteína», «Hidratos», «Verdura», «Grasa»…"),
  alimentos: Alimentos,
})

const IdQueSeConserva = z
  .string()
  .optional()
  .describe("El id que da ver_dieta, solo si es algo que ya existía. En lo nuevo, omítelo.")

export const ComidaDeEntrada = z.strictObject({
  id: IdQueSeConserva,
  nombre: z.string().describe("«Desayuno», «Comida», «Merienda», «Cena»…"),
  hora: Hora.nullable().optional().describe("Hora orientativa HH:MM"),
  indicacion: z
    .string()
    .nullable()
    .optional()
    .describe("Frase breve que el cliente lee en esa comida"),
  opciones: z
    .array(OpcionDeEntrada)
    .max(20)
    .optional()
    .describe(
      "Platos completos entre los que el cliente elige uno. Usa esto o «intercambio», no los dos.",
    ),
  intercambio: z
    .array(ColumnaDeEntrada)
    .max(6)
    .optional()
    .describe(
      "Tabla de intercambio: el cliente monta su plato con un alimento de cada columna. Los de una misma columna deben ser equivalentes en cantidad.",
    ),
})
export type ComidaDeEntrada = z.infer<typeof ComidaDeEntrada>

export const TipoDeDiaDeEntrada = z.strictObject({
  id: IdQueSeConserva,
  nombre: z.string().describe("«Día de entreno», «Día de descanso», «Todos los días»…"),
  objetivo: MacrosDeEntrada.nullable()
    .optional()
    .describe("Calorías y macros del día. Obligatorio si el tipo de día no lleva comidas"),
  margen_kcal: z
    .number()
    .int()
    .min(0)
    .max(1000)
    .optional()
    .describe("Más o menos cuántas kcal alrededor del objetivo se dan por buenas: 100"),
  comidas: z
    .array(ComidaDeEntrada)
    .max(10)
    .default([])
    .describe("En el orden del día. Vacío si solo se dan objetivos, sin menú"),
})
export type TipoDeDiaDeEntrada = z.infer<typeof TipoDeDiaDeEntrada>

const TipoDelDia = z.string().optional().describe("Nombre del tipo de día")
/** Admite «miércoles» y «Sábado», que es como se leen en las respuestas. */
export const SemanaDeEntrada = z.preprocess(
  (semana) =>
    semana && typeof semana === "object"
      ? Object.fromEntries(Object.entries(semana).map(([dia, tipo]) => [igualar(dia), tipo]))
      : semana,
  z.strictObject(
    Object.fromEntries(DIAS.map((dia) => [dia, TipoDelDia])) as Record<
      (typeof DIAS)[number],
      typeof TipoDelDia
    >,
  ),
)
export type SemanaDeEntrada = z.infer<typeof SemanaDeEntrada>

export const SuplementosDeEntrada = z
  .array(z.string())
  .max(10)
  .describe("Como «Suplemento · dosis»: «Creatina monohidrato · 3 g al día»")

export const IndicacionesDeEntrada = z
  .array(
    z.strictObject({
      titulo: z.string().describe("«Agua», «Fin de semana»…"),
      texto: z.string().describe("Lo que leerá el cliente"),
    }),
  )
  .max(10)
  .describe("Pautas generales para toda la dieta")

// Con los límites del contrato aquí, un fallo nombra el campo de la herramienta y no el de la API.
const { pesoKg, grasaPct, factorActividad } = CalculoDeGastoSchema.shape

export const CalculoDeEntrada = z
  .strictObject({
    peso_kg: pesoKg,
    altura_cm: z.number().min(100).max(250),
    edad: z.number().min(10).max(100),
    sexo: z.enum(["hombre", "mujer"]),
    grasa_pct: grasaPct.optional(),
    factor_actividad: factorActividad.describe("De 1,2 (sedentario) a 2,2 (muy activo)"),
    nota: z.string().nullable().optional().describe("Cómo se llegó al objetivo"),
  })
  .describe(
    "Datos con los que se calculó el gasto (Mifflin-St Jeor por el factor de actividad), solo si se conocen de verdad. Son datos de salud: exigen el consentimiento del cliente.",
  )

export const CamposDieta = {
  nombre: z.string().describe("Título de la dieta que ve el cliente: «Déficit suave · fase 1»"),
  tipos_de_dia: z
    .array(TipoDeDiaDeEntrada)
    .min(1)
    .max(7)
    .describe(
      "Uno si todos los días son iguales; varios si cambia, por ejemplo entreno y descanso",
    ),
  semana: SemanaDeEntrada.optional().describe(
    "Qué tipo de día toca de lunes a domingo, por su nombre. Se puede omitir si solo hay un tipo",
  ),
  indicaciones: IndicacionesDeEntrada.optional(),
  suplementos: SuplementosDeEntrada.optional(),
  nota: z
    .string()
    .nullable()
    .optional()
    .describe("Mensaje que el cliente lee arriba de su pestaña Nutrición"),
  registrar_comidas: z
    .boolean()
    .default(true)
    .describe("Si el cliente puede marcar cada comida como hecha"),
  calculo: CalculoDeEntrada.optional(),
}
export const DietaDeEntrada = z.strictObject(CamposDieta)
export type DietaDeEntrada = z.infer<typeof DietaDeEntrada>

// ─── Alimentos escritos en una línea ───

const MEDIDA =
  "(?:\\d+(?:[.,/]\\d+)?(?:\\s*[-–]\\s*\\d+(?:[.,]\\d+)?)?\\s*(?:g|gr|kg|mg|ml|cl|l|uds?|unidad(?:es)?|cucharad(?:it)?as?|cdas?|cditas?|rebanadas?|lonchas?|rodajas?|tazas?|vasos?|puñados?|latas?|piezas?)\\.?)"
const DELANTE = new RegExp(`^(${MEDIDA})\\s+(?:de\\s+)?(\\S.*)$`, "iu")
const DETRAS = new RegExp(`^(.*?[^\\s:,(–-])\\s*[:,(–-]?\\s+?\\(?(${MEDIDA}|al gusto)\\)?$`, "iu")

/** «Pan integral · 60 g». También entiende «60 g de pan integral» y «Pan integral 60 g». */
export function separarCantidad(linea: string): Alimento {
  const texto = linea.trim().replace(/\s+/g, " ")
  const punto = texto.lastIndexOf("·")
  if (punto > 0)
    return {
      nombre: texto.slice(0, punto).trim(),
      cantidad: texto.slice(punto + 1).trim() || null,
    }
  const delante = DELANTE.exec(texto)
  if (delante) {
    const nombre = delante[2]!
    return {
      nombre: nombre.charAt(0).toLocaleUpperCase("es") + nombre.slice(1),
      cantidad: delante[1]!,
    }
  }
  const detras = DETRAS.exec(texto)
  if (detras) return { nombre: detras[1]!, cantidad: detras[2]! }
  return { nombre: texto, cantidad: null }
}

function alimentos(lineas: string[], donde: string): Alimento[] {
  return lineas.map((linea) => {
    const alimento = separarCantidad(linea)
    if (alimento.nombre === "") throw new ErrorDeHerramienta(`${donde}: hay un alimento vacío.`)
    if (
      alimento.nombre.length > LIMITES.alimento ||
      (alimento.cantidad?.length ?? 0) > LIMITES.cantidad
    )
      throw new ErrorDeHerramienta(
        `${donde}: «${linea}» es demasiado largo. El alimento admite ${LIMITES.alimento} caracteres y la cantidad ${LIMITES.cantidad}; las aclaraciones van en la nota.`,
      )
    return alimento
  })
}

// ─── Hacia el documento de la app ───

/** Cambia solo las cifras que llegan; `null` borra una. Sin ninguna, no hay objetivo. */
export function aMacros(
  entrada: MacrosDeEntrada | null | undefined,
  anterior: Macros | null = null,
): Macros | null {
  if (entrada === null) return null
  const cifra = (nueva: number | null | undefined, vieja: number | null | undefined) =>
    nueva === undefined ? (vieja ?? null) : nueva === null ? null : Math.round(nueva)
  const macros = {
    kcal: cifra(entrada?.kcal, anterior?.kcal),
    proteinaG: cifra(entrada?.proteina_g, anterior?.proteinaG),
    hidratosG: cifra(entrada?.hidratos_g, anterior?.hidratosG),
    grasaG: cifra(entrada?.grasa_g, anterior?.grasaG),
  }
  return tieneAlgunNumero(macros) ? macros : null
}

/** Conserva un id que ya existía, una sola vez; en cualquier otro caso da uno nuevo. */
export type Ids = (propuesto?: string) => string

export function idsDe(...tipos: TipoDeDia[]): Ids {
  const libres = new Set(tipos.flatMap((tipo) => [tipo.id, ...tipo.comidas.map((c) => c.id)]))
  return (propuesto) =>
    propuesto !== undefined && libres.delete(propuesto) ? propuesto : randomUUID()
}

export function aComida(entrada: ComidaDeEntrada, tipo: string, ids: Ids): Comida {
  const donde = `«${entrada.nombre}» de «${tipo}»`
  const opciones = entrada.opciones ?? []
  const columnas = entrada.intercambio ?? []
  if (opciones.length > 0 === columnas.length > 0)
    throw new ErrorDeHerramienta(
      `${donde}: necesita «opciones» (platos entre los que elegir) o «intercambio» (un alimento de cada columna), una de las dos cosas.`,
    )
  const base = {
    id: ids(entrada.id),
    nombre: entrada.nombre,
    hora: entrada.hora ? horaCompleta(entrada.hora) : null,
    indicacion: entrada.indicacion || null,
  }
  if (columnas.length > 0)
    return {
      ...base,
      forma: "intercambio",
      columnas: columnas.map((columna) => ({
        nombre: columna.nombre,
        alimentos: alimentos(columna.alimentos, `${donde}, columna «${columna.nombre}»`),
      })),
    }
  const grupos = new Map<string | null, typeof opciones>()
  for (const opcion of opciones) {
    const grupo = opcion.grupo?.trim() || null
    grupos.set(grupo, [...(grupos.get(grupo) ?? []), opcion])
  }
  return {
    ...base,
    forma: "alternativas",
    grupos: [...grupos].map(([nombre, suyas]) => ({
      nombre,
      alternativas: suyas.map((opcion) => ({
        id: randomUUID(),
        titulo: opcion.titulo,
        alimentos: alimentos(opcion.alimentos, `${donde}, opción «${opcion.titulo}»`),
        nota: opcion.nota || null,
        macros: aMacros(opcion.macros),
      })),
    })),
  }
}

export function aTipoDeDia(entrada: TipoDeDiaDeEntrada, ids: Ids): TipoDeDia {
  const objetivo = aMacros(entrada.objetivo)
  if (entrada.comidas.length === 0 && objetivo === null)
    throw new ErrorDeHerramienta(
      `«${entrada.nombre}» no tiene comidas ni objetivo: necesita al menos una de las dos cosas.`,
    )
  return {
    id: ids(entrada.id),
    nombre: entrada.nombre,
    objetivo,
    ...(entrada.margen_kcal !== undefined && { margenKcal: entrada.margen_kcal }),
    comidas: entrada.comidas.map((comida) => aComida(comida, entrada.nombre, ids)),
  }
}

/** Busca por id o por nombre, como lo diría una persona. */
export function buscarPorNombre<T extends { id: string; nombre: string }>(
  lista: T[],
  cual: string,
  que: string,
): T {
  const porId = lista.find((elemento) => elemento.id === cual)
  if (porId) return porId
  const iguales = lista.filter((elemento) => igualar(elemento.nombre) === igualar(cual))
  if (iguales.length === 1) return iguales[0]!
  if (iguales.length > 1)
    throw new ErrorDeHerramienta(
      `Hay ${iguales.length} ${que} que se llaman «${cual}». Usa su id: ${iguales.map((e) => e.id).join(", ")}.`,
    )
  throw new ErrorDeHerramienta(
    `No hay ${que} que se llamen «${cual}». Hay: ${lista.map((e) => `«${e.nombre}»`).join(", ") || "ninguno"}.`,
  )
}

/** La semana elige los tipos de día por su nombre: con dos iguales no se sabría cuál toca. */
export function sinNombresRepetidos(tipos: { nombre: string }[]): void {
  const nombres = tipos.map(({ nombre }) => igualar(nombre))
  const repetido = tipos.find((_, i) => nombres.indexOf(nombres[i]!) < i)
  if (repetido)
    throw new ErrorDeHerramienta(
      `Hay dos tipos de día que se llaman «${repetido.nombre}». Ponles nombres distintos: la semana los elige por su nombre.`,
    )
}

/** Los siete días; lo que no llegue se queda como estaba en `anterior`. */
export function aSemana(
  entrada: SemanaDeEntrada | undefined,
  tipos: TipoDeDia[],
  anterior: string[] = [],
): string[] {
  const semana = DIAS.map((dia, i) => {
    const cual = entrada?.[dia]
    if (cual !== undefined) return buscarPorNombre(tipos, cual, "tipos de día").id
    if (tipos.length === 1) return tipos[0]!.id
    return tipos.some((tipo) => tipo.id === anterior[i]) ? anterior[i]! : null
  })
  const faltan = DIAS.filter((_, i) => semana[i] === null)
  if (faltan.length > 0)
    throw new ErrorDeHerramienta(
      `Falta decir en «semana» qué tipo de día toca: ${faltan.map(conTilde).join(", ")}. Hay: ${tipos.map((t) => `«${t.nombre}»`).join(", ")}.`,
    )
  return semana as string[]
}

const clavesDeSuplemento = (nombre: string): string =>
  // La app apunta cualquier creatina en el mismo campo del día.
  /creatina/i.test(nombre) ? "creatina" : igualar(nombre)

export function aSuplementos(lineas: string[]): { nombre: string; dosis: string | null }[] {
  const suplementos = lineas.map((linea) => {
    const { nombre, cantidad } = separarCantidad(linea)
    return { nombre, dosis: cantidad }
  })
  if (new Set(suplementos.map((s) => clavesDeSuplemento(s.nombre))).size !== suplementos.length)
    throw new ErrorDeHerramienta(
      "Hay suplementos repetidos: el cliente marca cada uno por su nombre, así que deben ser distintos.",
    )
  return suplementos
}

export function aCalculo(
  entrada: z.infer<typeof CalculoDeEntrada>,
): NonNullable<DocumentoDieta["calculo"]> {
  return {
    pesoKg: entrada.peso_kg,
    alturaCm: Math.round(entrada.altura_cm),
    edad: Math.floor(entrada.edad),
    sexo: entrada.sexo,
    grasaPct: entrada.grasa_pct ?? null,
    factorActividad: entrada.factor_actividad,
    nota: entrada.nota ?? null,
  }
}

export const comprobarDocumento = (documento: DocumentoDieta): DocumentoDieta =>
  validar(DocumentoDietaParaGuardarSchema, documento)

/** `ids` son los de las dietas que ya tenía: conservarlos mantiene lo que el cliente ha marcado. */
export function aDocumento(entrada: DietaDeEntrada, ids: Ids): DocumentoDieta {
  sinNombresRepetidos(entrada.tipos_de_dia)
  const tiposDeDia = entrada.tipos_de_dia.map((tipo) => aTipoDeDia(tipo, ids))
  return comprobarDocumento({
    formato: 1,
    nombre: entrada.nombre,
    tiposDeDia,
    semana: aSemana(entrada.semana, tiposDeDia),
    indicaciones: entrada.indicaciones ?? [],
    suplementos: aSuplementos(entrada.suplementos ?? []),
    nota: entrada.nota ?? null,
    registroComidas: entrada.registrar_comidas,
    ...(entrada.calculo && { calculo: aCalculo(entrada.calculo) }),
  })
}
