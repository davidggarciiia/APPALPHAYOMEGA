import { createHash } from "node:crypto"
import {
  ZONA_AGENDA,
  type EstadoConsentimiento,
  type EstadoUsuario,
  type FichaDeUsuario,
  type ListadoAsignados,
  type ListadoUsuarios,
} from "@alpha-omega/shared"
import { z } from "zod"

import { fechaSql } from "../../agenda/fechas.js"
import { ErrorDeHerramienta, ErrorDeLaApi, type ContextoIa } from "../herramienta.js"
import { siNoExiste } from "./lecturas-entreno.js"

// ─── Campos de entrada que se repiten ───

export const IdCliente = z
  .uuid()
  .describe(
    "Id del cliente. El entrenador lo saca de buscar_clientes; el nutricionista, de mis_clientes. No te lo inventes.",
  )

export const Fecha = z.iso.date({
  error: ({ input }) =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(input))
      ? "Esa fecha no existe en el calendario"
      : "Escribe la fecha como AAAA-MM-DD",
})

export const Hora = z
  .string()
  .regex(/^([01]?\d|2[0-3]):[0-5]\d$/, "Escribe la hora como HH:MM, por ejemplo 08:30")

/** Toda herramienta delicada la lleva: si a la IA se le olvida, enseña en vez de escribir. */
export const SoloComprobar = z
  .boolean()
  .default(true)
  .describe(
    "Por defecto true: no escribe nada, solo devuelve lo que pasaría para enseñárselo a la persona. Repite con false cuando lo apruebe.",
  )

export const SOLO_COMPROBADO =
  "Nada todavía: es una comprobación. Si la persona lo aprueba, repite con solo_comprobar: false."

export const horaCompleta = (hora: string): string => hora.padStart(5, "0")

// ─── Fechas y números para leer ───

export const DIAS = [
  "lunes",
  "martes",
  "miercoles",
  "jueves",
  "viernes",
  "sabado",
  "domingo",
] as const
export type Dia = (typeof DIAS)[number]

/** 0 = lunes, 6 = domingo. */
export const indiceDelDia = (fecha: string): number => (fechaSql(fecha).getUTCDay() + 6) % 7
export const nombreDelDia = (fecha: string): Dia => DIAS[indiceDelDia(fecha)]!

const CALENDARIO = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_AGENDA })
const RELOJ = new Intl.DateTimeFormat("es-ES", {
  timeZone: ZONA_AGENDA,
  hour: "2-digit",
  minute: "2-digit",
})

/** El día de Madrid de un instante de la API, `AAAA-MM-DD`. */
export const diaDe = (instante: string): string => CALENDARIO.format(new Date(instante))
/** «2026-12-31 18:05», hora de Madrid. */
export const momentoDe = (instante: string): string =>
  `${diaDe(instante)} ${RELOJ.format(new Date(instante))}`

export const unDecimal = (valor: number): number => Math.round(valor * 10) / 10
export const media = (valores: number[]): number | null =>
  valores.length === 0 ? null : valores.reduce((suma, v) => suma + v, 0) / valores.length

// ─── Respuestas breves ───

/** Quita lo que no aporta: la IA lee menos y entiende lo mismo. */
export function sinVacios<T extends object>(objeto: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(objeto).filter(
      ([, valor]) =>
        valor !== null && valor !== undefined && !(Array.isArray(valor) && valor.length === 0),
    ),
  ) as Partial<T>
}

/** La lista recortada y, si sobra algo, cuánto. `total` si la API sabe que hay más. */
export function recortar<T>(
  lista: T[],
  maximo: number,
  total = lista.length,
): { visibles: T[]; aviso: string | undefined } {
  const visibles = lista.slice(0, maximo)
  const faltan = total - visibles.length
  return { visibles, aviso: faltan > 0 ? `Hay ${faltan} más que no se muestran.` : undefined }
}

/** Para comparar nombres como los diría una persona: sin tildes, mayúsculas ni espacios de más. */
export const igualar = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim()

export function consulta(parametros: Record<string, string | number | undefined>): string {
  const busqueda = new URLSearchParams()
  for (const [clave, valor] of Object.entries(parametros))
    if (valor !== undefined) busqueda.set(clave, String(valor))
  return `?${busqueda}`
}

// ─── Personas ───

export type Persona = { id: string; nombre: string; estado: EstadoUsuario }

type ConNombre = { id: string; nombre: string; apellidos: string | null; estado: EstadoUsuario }
export const persona = ({ id, nombre, apellidos, estado }: ConNombre): Persona => ({
  id,
  nombre: [nombre, apellidos].filter(Boolean).join(" "),
  estado,
})

/** De quién se habla. Devolver su nombre deja ver al momento si el id era de otra persona. */
export async function leerCliente(contexto: ContextoIa, clienteId: string): Promise<Persona> {
  if (contexto.usuario.rol === "nutricionista") {
    const { usuarios } = await contexto.pedir<ListadoAsignados>("GET", "/mis-clientes")
    const asignado = usuarios.find((usuario) => usuario.id === clienteId)
    if (!asignado)
      throw new ErrorDeHerramienta(
        "Ese cliente no está asignado a tu cuenta o ya no es cliente. Mira quiénes lo están con mis_clientes; las asignaciones las hace el entrenador.",
      )
    return persona(asignado)
  }
  const ficha = await siNoExiste(
    contexto.pedir<FichaDeUsuario>("GET", `/usuarios/${clienteId}`),
    "No hay ningún cliente con ese id. Búscalo con buscar_clientes.",
  )
  if (ficha.rol !== "cliente")
    throw new ErrorDeHerramienta(
      `${persona(ficha).nombre} no es un cliente (es ${ficha.rol}). Revisa el id.`,
    )
  return persona(ficha)
}

/** Todas las cuentas de un rol, por páginas. Solo para el entrenador. */
export async function leerPersonas(
  contexto: ContextoIa,
  rol: "cliente" | "nutricionista",
): Promise<Map<string, Persona>> {
  const personas = new Map<string, Persona>()
  for (;;) {
    const { usuarios, total } = await contexto.pedir<ListadoUsuarios>(
      "GET",
      `/usuarios${consulta({ rol, limite: 200, desde: personas.size })}`,
    )
    for (const usuario of usuarios) personas.set(usuario.id, persona(usuario))
    if (usuarios.length === 0 || personas.size >= total) return personas
  }
}

// ─── Consentimiento de salud ───

const SIN_CONSENTIMIENTO =
  "aún no ha dado su consentimiento para tratar sus datos de salud. Solo puede darlo esa persona, desde su app; nadie puede aceptarlo por ella."

/** Vacío si se puede guardar; si no, por qué no. */
export async function faltaConsentimiento(
  contexto: ContextoIa,
  cliente: Persona,
): Promise<string | undefined> {
  const { vigente } = await contexto.pedir<EstadoConsentimiento>(
    "GET",
    `/seguimiento/clientes/${cliente.id}/consentimiento`,
  )
  return vigente ? undefined : `${cliente.nombre} ${SIN_CONSENTIMIENTO}`
}

/** Cambia los conflictos de la API por qué ha pasado y qué hacer. */
export async function explicando<T>(
  cliente: Persona,
  peticion: Promise<T>,
  siHaCambiado = "Alguien lo ha cambiado a la vez. Vuelve a leerlo y repite el cambio.",
): Promise<T> {
  try {
    return await peticion
  } catch (error) {
    if (!(error instanceof ErrorDeLaApi)) throw error
    if (error.codigo === "consentimiento_pendiente")
      throw new ErrorDeHerramienta(
        `No se ha guardado nada: ${cliente.nombre} ${SIN_CONSENTIMIENTO} Cuando lo haga, repítelo.`,
      )
    if (error.codigo === "revision_obsoleta")
      throw new ErrorDeHerramienta(`No se ha guardado nada. ${siHaCambiado}`)
    throw error
  }
}

/**
 * Identificador de una operación a partir de su contenido. Si la IA repite la llamada porque
 * perdió la respuesta, la API reconoce la operación y no la apunta dos veces.
 */
export function operacionDe(...partes: (string | number | null)[]): string {
  const h = createHash("sha256").update(JSON.stringify(partes)).digest("hex")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}
