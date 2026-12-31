import {
  IdUsuarioSchema as IdSchema,
  MAX_FICHAS_POR_LOTE,
  type Ejercicio,
  type FilaDeCatalogo,
  type IndiceEjercicios,
  type ListadoEjercicios,
} from "@alpha-omega/shared"

import { ErrorDeHerramienta, ErrorDeLaApi, type ContextoIa } from "../herramienta.js"
import { claveDeNombre, parecido, plegar } from "./texto-entreno.js"

export type EjercicioElegido = { id: string; nombre: string }
/** Nombre pedido → ejercicio del catálogo, o por qué no se puede usar. */
export type Resolucion = { ejercicio: EjercicioElegido } | { fallo: string }

const PAGINA = 100
const CANDIDATOS = 6
const PARECIDO_MINIMO = 0.3

/** Hace unas pocas peticiones a la vez y conserva el orden. */
export async function porTandas<T, R>(
  elementos: readonly T[],
  hacer: (elemento: T) => Promise<R>,
  tamano = 5,
): Promise<R[]> {
  const hechos: R[] = []
  for (let i = 0; i < elementos.length; i += tamano)
    hechos.push(...(await Promise.all(elementos.slice(i, i + tamano).map(hacer))))
  return hechos
}

export function buscarEnCatalogo(
  contexto: ContextoIa,
  filtros: Record<string, string | number | undefined>,
): Promise<IndiceEjercicios> {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(filtros))
    if (valor !== undefined && valor !== "") consulta.set(clave, String(valor))
  return contexto.pedir("GET", `/ejercicios/indice/pagina?${consulta}`)
}

export async function catalogoEntero(contexto: ContextoIa): Promise<FilaDeCatalogo[]> {
  const primera = await buscarEnCatalogo(contexto, { limite: PAGINA })
  const desplazamientos = Array.from(
    { length: Math.max(0, Math.ceil(primera.total / PAGINA) - 1) },
    (_, i) => (i + 1) * PAGINA,
  )
  const resto = await porTandas(desplazamientos, (desplazamiento) =>
    buscarEnCatalogo(contexto, { limite: PAGINA, desplazamiento }),
  )
  return [primera, ...resto].flatMap(({ ejercicios }) => ejercicios)
}

/** El que se llama igual sin contar tildes; si no, el único con las mismas palabras. */
export function elegirPorNombre<T extends { nombre: string }>(
  buscado: string,
  filas: readonly T[],
): T | null {
  const literal = buscado.trim().replace(/\s+/g, " ").toLocaleLowerCase("es")
  const exacto = filas.find((f) => f.nombre.toLocaleLowerCase("es") === literal)
  if (exacto) return exacto
  for (const forma of [plegar, claveDeNombre]) {
    const iguales = filas.filter((f) => forma(f.nombre) === forma(buscado))
    if (iguales.length > 0) return iguales.length === 1 ? iguales[0]! : null
  }
  return null
}

/** Los que el entrenador más pone en sus planes. */
export async function leerHabituales(contexto: ContextoIa): Promise<Set<string>> {
  const { ejercicios } = await contexto.pedir<IndiceEjercicios>(
    "GET",
    "/ejercicios/indice/frecuentes",
  )
  return new Set(ejercicios.map(({ id }) => id))
}

const DE_SALA = /\b(?:barra|mancuernas?|maquina|poleas?)\b/

/**
 * Del más parecido al menos. La API los da por orden alfabético, y así el press de banca de toda
 * la vida sale detrás de veinte variantes: suben los habituales del entrenador y lo que usa el
 * material de cualquier sala.
 */
export function ordenarPorParecido(
  buscado: string,
  filas: readonly FilaDeCatalogo[],
  habituales: ReadonlySet<string>,
): { fila: FilaDeCatalogo; puntos: number }[] {
  return filas
    .map((fila) => {
      const puntos = parecido(buscado, fila.nombre)
      const extra =
        (habituales.has(fila.id) ? 0.5 : 0) + (DE_SALA.test(plegar(fila.nombre)) ? 0.15 : 0)
      return { fila, puntos: puntos > PARECIDO_MINIMO || !buscado ? puntos + extra : 0 }
    })
    .sort((x, y) => y.puntos - x.puntos)
}

/** Los de una lista corta (un plan, una sesión), con el que más se parece delante. */
export const nombresParecidos = (buscado: string, lista: readonly { nombre: string }[]): string =>
  [...lista]
    .sort((a, b) => parecido(buscado, b.nombre) - parecido(buscado, a.nombre))
    .map((e) => e.nombre)
    .join(", ")

/** Para una errata o un plural, que dejan vacía la búsqueda de la API. */
export const soloParecidos = (
  buscado: string,
  filas: readonly FilaDeCatalogo[],
): FilaDeCatalogo[] => filas.filter((f) => parecido(buscado, f.nombre) > PARECIDO_MINIMO)

function sugerencias(
  buscado: string,
  filas: readonly FilaDeCatalogo[],
  habituales: ReadonlySet<string>,
): string {
  const publicados = filas.filter((f) => f.estado === "publicado")
  return ordenarPorParecido(buscado, publicados, habituales)
    .slice(0, CANDIDATOS)
    .map(({ fila }) => `«${fila.nombre}»`)
    .join(", ")
}

async function porId(contexto: ContextoIa, id: string): Promise<Resolucion> {
  try {
    const { nombre, estado } = await contexto.pedir<Ejercicio>("GET", `/ejercicios/${id}`)
    if (estado === "retirado") return { fallo: `«${nombre}» está retirado del catálogo` }
    return { ejercicio: { id, nombre } }
  } catch (error) {
    if (error instanceof ErrorDeLaApi && error.estado === 404)
      return { fallo: `no hay ningún ejercicio con el id ${id}` }
    throw error
  }
}

/**
 * Busca cada nombre (o id) en el catálogo. Solo acepta coincidencias claras: ante la duda devuelve
 * los parecidos, porque un ejercicio equivocado le llegaría al cliente. `propios`: los que ya hace
 * el cliente, que se proponen antes.
 */
export async function resolverEjercicios(
  contexto: ContextoIa,
  buscados: readonly string[],
  propios: Iterable<string> = [],
): Promise<Map<string, Resolucion>> {
  const resueltos = new Map<string, Resolucion>()
  const dudosos: { buscado: string; filas: FilaDeCatalogo[]; retirado: boolean }[] = []
  await porTandas([...new Set(buscados)], async (buscado) => {
    if (IdSchema.safeParse(buscado.trim()).success)
      return resueltos.set(buscado, await porId(contexto, buscado.trim()))
    const { ejercicios: filas } = await buscarEnCatalogo(contexto, {
      buscar: buscado.trim().slice(0, 120),
      estado: "todos",
      limite: PAGINA,
    })
    const elegido = elegirPorNombre(buscado, filas)
    if (elegido?.estado === "publicado")
      return resueltos.set(buscado, { ejercicio: { id: elegido.id, nombre: elegido.nombre } })
    return dudosos.push({ buscado, filas, retirado: elegido !== null })
  })
  if (dudosos.length === 0) return resueltos

  // Un plural o una errata dejan la búsqueda vacía: se compara con todo el catálogo, una vez.
  const [delEntrenador, todos] = await Promise.all([
    leerHabituales(contexto),
    dudosos.some(({ filas }) => filas.length === 0) ? catalogoEntero(contexto) : [],
  ])
  const habituales = new Set([...delEntrenador, ...propios])
  for (const { buscado, filas, retirado } of dudosos) {
    const elegido = filas.length === 0 ? elegirPorNombre(buscado, todos) : null
    if (elegido) {
      resueltos.set(buscado, { ejercicio: { id: elegido.id, nombre: elegido.nombre } })
      continue
    }
    const cercanos = filas.length > 0 ? filas : soloParecidos(buscado, todos)
    const parecidos = sugerencias(buscado, cercanos, habituales)
    resueltos.set(buscado, {
      fallo:
        `«${buscado}» ${retirado ? "está retirado del catálogo" : "no está con ese nombre exacto"}. ` +
        (parecidos
          ? `Parecidos: ${parecidos}`
          : "No hay ninguno parecido: usa buscar_ejercicios o crear_ejercicio"),
    })
  }
  return resueltos
}

export async function resolverUno(
  contexto: ContextoIa,
  buscado: string,
): Promise<EjercicioElegido> {
  const resolucion = (await resolverEjercicios(contexto, [buscado])).get(buscado)!
  if ("fallo" in resolucion) throw new ErrorDeHerramienta(`${resolucion.fallo}.`)
  return resolucion.ejercicio
}

/** Nombre y estado de ejercicios que ya están en una rutina o un plan, también los retirados. */
export async function fichasDeEjercicios(
  contexto: ContextoIa,
  ids: readonly string[],
): Promise<Map<string, Pick<Ejercicio, "nombre" | "estado">>> {
  const unicos = [...new Set(ids)]
  const lotes = Array.from({ length: Math.ceil(unicos.length / MAX_FICHAS_POR_LOTE) }, (_, i) =>
    unicos.slice(i * MAX_FICHAS_POR_LOTE, (i + 1) * MAX_FICHAS_POR_LOTE),
  )
  const fichas = await porTandas(lotes, (lote) =>
    contexto.pedir<ListadoEjercicios>("GET", `/ejercicios/fichas/lote?ids=${lote.join(",")}`),
  )
  return new Map(
    fichas.flatMap(({ ejercicios }) =>
      ejercicios.map(({ id, nombre, estado }) => [id, { nombre, estado }] as const),
    ),
  )
}

/** Un ejercicio dentro de una lista corta y conocida (la sesión, el plan): basta con acercarse. */
export function encontrarEnLista<T extends { nombre: string }>(
  buscado: string,
  lista: readonly T[],
): T | null {
  const elegido = elegirPorNombre(buscado, lista)
  if (elegido) return elegido
  const pedidas = claveDeNombre(buscado).split(" ")
  const contienen = lista.filter((f) => {
    const tiene = new Set(claveDeNombre(f.nombre).split(" "))
    return pedidas.every((p) => tiene.has(p))
  })
  return contienen.length === 1 ? contienen[0]! : null
}
