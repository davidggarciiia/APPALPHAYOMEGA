import type {
  BuscarEjercicios,
  CrearEjercicio,
  EditarEjercicio,
  Ejercicio,
  FilaDeCatalogo,
  IndiceEjercicios,
  ListadoEjercicios,
  ListadoMedios,
} from "@alpha-omega/shared"
import {
  BuscarEjerciciosSchema,
  EjercicioSchema,
  IndiceEjerciciosSchema,
  LoteDeFichasSchema,
  ListadoEjerciciosSchema,
  ListadoMediosSchema,
} from "@alpha-omega/shared"
import { ErrorDelServidor, ErrorDePeticion } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

/** Filtros como los escribe la pantalla. Lo que falte lo rellena el contrato. */
export type FiltrosDeCatalogo = Partial<BuscarEjercicios>

/**
 * Ya hay otro ejercicio con ese nombre.
 *
 * Tiene clase propia porque es el único rechazo que el formulario pinta en un
 * campo concreto. El adaptador lo traduce desde la respuesta del servidor y la
 * pantalla no interpreta códigos ni textos.
 */
export class ErrorDeNombreDuplicado extends Error {}

/**
 * Lo que las pantallas del catálogo necesitan del servidor.
 *
 * Las pantallas reciben este objeto en lugar de importar las llamadas. El
 * adaptador real se construye sobre el transporte autenticado común, y las
 * pruebas usan un catálogo en memoria que cumple los mismos esquemas.
 */
export type ApiDeCatalogo = {
  buscar: (filtros: FiltrosDeCatalogo) => Promise<ListadoEjercicios>
  indice?: (filtros: FiltrosDeCatalogo, signal?: AbortSignal) => Promise<IndiceEjercicios>
  frecuentes?: (signal: AbortSignal) => Promise<IndiceEjercicios | null>
  lote?: (ids: string[], signal?: AbortSignal) => Promise<Ejercicio[] | null>
  leer: (id: string, signal?: AbortSignal) => Promise<Ejercicio>
  crear: (datos: CrearEjercicio) => Promise<Ejercicio>
  editar: (id: string, datos: EditarEjercicio) => Promise<Ejercicio>
  /** Retirar y reponer devuelven la ficha ya cambiada. Repetirlos no es un error. */
  retirar: (id: string) => Promise<Ejercicio>
  reponer: (id: string) => Promise<Ejercicio>
  /** Figuras que el servidor tiene importadas. Solo el entrenador. */
  medios: () => Promise<ListadoMedios>
  /** Asocia una figura del índice, o la quita con `null`. Devuelve la ficha cambiada. */
  asignarFigura: (id: string, medioId: string | null) => Promise<Ejercicio>
}

export type EntradaCatalogo = Ejercicio | FilaDeCatalogo

/** Las instalaciones anteriores y los catálogos locales entregan la ficha entera. */
export function paginaDelCatalogo(
  api: ApiDeCatalogo,
  filtros: FiltrosDeCatalogo,
  signal: AbortSignal,
): Promise<IndiceEjercicios> {
  return api.indice ? api.indice(filtros, signal) : api.buscar(filtros)
}

function consultaDe(filtros: FiltrosDeCatalogo): string {
  const consulta = new URLSearchParams()
  for (const [clave, valor] of Object.entries(BuscarEjerciciosSchema.parse(filtros))) {
    if (valor !== undefined) consulta.set(clave, String(valor))
  }
  return consulta.toString()
}

export function crearApiDeCatalogo(pedir: PeticionAutenticada): ApiDeCatalogo {
  // La compatibilidad solo vale para esta instancia y se decide tras un 404 de ruta.
  let indiceDisponible = true
  async function escribir(
    ruta: string,
    method: string,
    datos?: CrearEjercicio,
  ): Promise<Ejercicio> {
    try {
      return await pedir(ruta, EjercicioSchema, {
        method,
        body: datos === undefined ? undefined : JSON.stringify(datos),
      })
    } catch (error) {
      if (error instanceof ErrorDePeticion && error.detalle.codigo === "nombre_duplicado") {
        throw new ErrorDeNombreDuplicado(error.message)
      }
      throw error
    }
  }

  return {
    buscar: (filtros) => pedir(`/ejercicios?${consultaDe(filtros)}`, ListadoEjerciciosSchema),
    indice: async (filtros, signal) => {
      const consulta = consultaDe(filtros)
      if (indiceDisponible) {
        try {
          return await pedir(`/ejercicios/indice/pagina?${consulta}`, IndiceEjerciciosSchema, {
            signal,
          })
        } catch (error) {
          if (signal?.aborted || !(error instanceof ErrorDelServidor) || error.codigo !== 404)
            throw error
          indiceDisponible = false
        }
      }
      return pedir(`/ejercicios?${consulta}`, ListadoEjerciciosSchema, { signal })
    },
    frecuentes: async (signal) => {
      if (!indiceDisponible) return null
      try {
        return await pedir("/ejercicios/indice/frecuentes", IndiceEjerciciosSchema, { signal })
      } catch (error) {
        if (!signal.aborted && error instanceof ErrorDelServidor && error.codigo === 404)
          return null
        throw error
      }
    },
    lote: async (ids, signal) => {
      const lista = ids.join(",")
      LoteDeFichasSchema.parse({ ids: lista })
      try {
        const { ejercicios } = await pedir(
          `/ejercicios/fichas/lote?ids=${encodeURIComponent(lista)}`,
          ListadoEjerciciosSchema,
          signal ? { signal } : undefined,
        )
        if (ejercicios.length !== ids.length || ejercicios.some((e, i) => e.id !== ids[i]))
          throw new Error("Las fichas no corresponden a esta rutina.")
        return ejercicios
      } catch (error) {
        if (!signal?.aborted && error instanceof ErrorDelServidor && error.codigo === 404)
          return null
        throw error
      }
    },
    leer: (id, signal) =>
      pedir(
        `/ejercicios/${encodeURIComponent(id)}`,
        EjercicioSchema,
        signal ? { signal } : undefined,
      ),
    crear: (datos) => escribir("/ejercicios", "POST", datos),
    editar: (id, datos) => escribir(`/ejercicios/${encodeURIComponent(id)}`, "PATCH", datos),
    retirar: (id) => escribir(`/ejercicios/${encodeURIComponent(id)}/retirar`, "POST"),
    reponer: (id) => escribir(`/ejercicios/${encodeURIComponent(id)}/reponer`, "POST"),
    medios: () => pedir("/ejercicios/medios", ListadoMediosSchema),
    asignarFigura: (id, medioId) =>
      pedir(`/ejercicios/${encodeURIComponent(id)}/figura`, EjercicioSchema, {
        method: "PUT",
        body: JSON.stringify({ medioId }),
      }),
  }
}
