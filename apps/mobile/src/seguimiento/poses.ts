import type { EstadoMedio, MedioFoto, VistaFoto } from "@alpha-omega/shared"
import { fechaCorta } from "../entrenamiento/plan/modelo"

type VistaEstandar = Exclude<VistaFoto, "otra">
export const VISTAS: Record<VistaEstandar, string> = {
  frente: "Frente",
  espalda: "Espalda",
  perfilIzquierdo: "Perfil izquierdo",
  perfilDerecho: "Perfil derecho",
}
export const VISTAS_ESTANDAR = Object.keys(VISTAS) as VistaEstandar[]
export const ORDEN_VISTAS: readonly VistaFoto[] = [...VISTAS_ESTANDAR, "otra"]
/** Un borrado no se deshace: entre la lista recibida y lo confirmado gana lo más avanzado. */
export const AVANCE: Record<EstadoMedio, number> = {
  pendiente: 0,
  disponible: 1,
  eliminando: 2,
  eliminado: 3,
}

/** «24 sep 2026»: entre fotos pasan meses, así que el año cuenta. */
const fecha = (dia: string): string => `${fechaCorta(dia)} ${dia.slice(0, 4)}`
/** Sin tildes, mayúsculas ni espacios de más: «perfil  Izquierdo» es «Perfil izquierdo». */
const comparable = (texto: string): string =>
  texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase()
const NOMBRES_ESTANDAR = new Set(Object.values(VISTAS).map(comparable))
/** Una «otra» que se llama como una vista estándar no puede parecer esa vista. */
const nombreDeOtra = (etiqueta: string): string =>
  NOMBRES_ESTANDAR.has(comparable(etiqueta)) ? `Otra: ${etiqueta}` : etiqueta

/** Cómo se nombra una foto dentro de su vista. */
type Rotulo = {
  /** Opción de fecha: «24 sep 2026 · Clienta Demo». */
  texto: string
  /** Lo mismo para el lector: «24 sep 2026, subida por Clienta Demo». */
  accesible: string
  /** Título visible sobre la foto; quién la subió ya va debajo. */
  titulo: string
}

/** Fotos comparables entre sí: misma vista y, en «otra», misma etiqueta. */
export type Grupo = {
  clave: string
  nombre: string
  enFrase: string
  /** De la más antigua a la más reciente. */
  fotos: MedioFoto[]
  rotulos: Map<string, Rotulo>
}

export function unicasPorId(fotos: MedioFoto[]): MedioFoto[] {
  const unicas = new Map<string, MedioFoto>()
  for (const foto of fotos) {
    const anterior = unicas.get(foto.id)
    if (!anterior || AVANCE[foto.estado] > AVANCE[anterior.estado]) unicas.set(foto.id, foto)
  }
  return [...unicas.values()]
}

export function delMismoDia(a: MedioFoto, b: MedioFoto): number {
  return a.creadoEn.localeCompare(b.creadoEn) || a.id.localeCompare(b.id)
}

export function agrupar(fotos: MedioFoto[]): Grupo[] {
  const grupos = new Map<string, Grupo>()
  for (const foto of unicasPorId(fotos)) {
    // Una foto pendiente aún no existe para nadie: ni se compara ni se anuncia.
    if (foto.estado === "pendiente") continue
    const otra = foto.vista === "otra"
    const clave = otra ? `otra:${foto.etiqueta ?? ""}` : foto.vista
    const nombre = otra
      ? nombreDeOtra(foto.etiqueta ?? "Otra")
      : VISTAS[foto.vista as VistaEstandar]
    const grupo: Grupo = grupos.get(clave) ?? {
      clave,
      nombre,
      enFrase: otra ? `«${nombre}»` : nombre.toLowerCase(),
      fotos: [],
      rotulos: new Map(),
    }
    grupo.fotos.push(foto)
    grupos.set(clave, grupo)
  }
  const lista = [...grupos.values()]
  for (const grupo of lista) {
    grupo.fotos.sort((a, b) => a.fechaToma.localeCompare(b.fechaToma) || delMismoDia(a, b))
    grupo.rotulos = rotulosDeFecha(grupo.fotos)
  }
  const posicion = (g: Grupo): number => ORDEN_VISTAS.indexOf(g.fotos[0]!.vista)
  return lista.sort((a, b) => posicion(a) - posicion(b) || a.nombre.localeCompare(b.nombre, "es"))
}

/**
 * «24 sep 2026»; si el mismo día hay dos fotos de la vista, se añade quién la
 * subió, y si también coincide, un número.
 */
function rotulosDeFecha(fotos: MedioFoto[]): Grupo["rotulos"] {
  const veces = new Map<string, number>()
  for (const f of fotos) veces.set(f.fechaToma, (veces.get(f.fechaToma) ?? 0) + 1)
  const usados = new Map<string, number>()
  const rotulos: Grupo["rotulos"] = new Map()
  for (const f of fotos) {
    const dia = fecha(f.fechaToma)
    if ((veces.get(f.fechaToma) ?? 0) < 2) {
      rotulos.set(f.id, { texto: dia, accesible: dia, titulo: dia })
      continue
    }
    const clave = `${f.fechaToma} ${f.autor.nombre}`
    const repetido = (usados.get(clave) ?? 0) + 1
    usados.set(clave, repetido)
    const orden = repetido > 1 ? ` (${repetido})` : ""
    rotulos.set(f.id, {
      texto: `${dia} · ${f.autor.nombre}${orden}`,
      accesible: `${dia}, subida por ${f.autor.nombre}${orden}`,
      titulo: `${dia}${orden}`,
    })
  }
  return rotulos
}

export const nombreDePose = (foto: Pick<MedioFoto, "vista" | "etiqueta">): string =>
  foto.vista === "otra" ? nombreDeOtra(foto.etiqueta ?? "Otra") : VISTAS[foto.vista]
export function parejaInicial(
  grupos: Grupo[],
): { grupo: Grupo; primera: MedioFoto; ultima: MedioFoto | undefined } | null {
  const posibles = grupos
    .map((grupo) => ({ grupo, disponibles: grupo.fotos.filter((f) => f.estado === "disponible") }))
    .filter((c) => c.disponibles.length)
  const pareja = posibles.find((c) => c.disponibles.length > 1) ?? posibles[0]
  if (!pareja) return null
  const { grupo, disponibles } = pareja
  return {
    grupo,
    primera: disponibles[0]!,
    ultima: disponibles.length > 1 ? disponibles.at(-1) : undefined,
  }
}
