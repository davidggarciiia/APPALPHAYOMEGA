import { z } from "zod"
import {
  LeadSchema,
  ListadoLeadsSchema,
  type ActualizarLead,
  type ConsultarLeads,
  type Lead,
  type ListadoLeads,
} from "@alpha-omega/shared"

import { ErrorDelServidor } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export type ApiLeads = {
  listar: (consulta: ConsultarLeads, signal?: AbortSignal) => Promise<ListadoLeads>
  actualizar: (id: string, cambio: ActualizarLead) => Promise<Lead>
  borrar: (id: string) => Promise<void>
}

/**
 * Con el acceso caducado, la petición renueva y pide repetir a mano todo lo que no sea una
 * lectura. Cambiar o borrar un lead da lo mismo hecho dos veces: se repite sin molestar.
 */
export async function repetirTrasRenovar<T>(peticion: () => Promise<T>): Promise<T> {
  try {
    return await peticion()
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Acceso renovado")) return peticion()
    throw error
  }
}

export function crearApiLeads(pedir: PeticionAutenticada): ApiLeads {
  const ruta = (id: string): string => `/leads/${encodeURIComponent(id)}`
  return {
    listar: ({ estado, despuesDe }, signal) => {
      const consulta = new URLSearchParams({
        ...(estado && { estado }),
        ...(despuesDe && { despuesDe }),
      }).toString()
      return pedir(`/leads${consulta && `?${consulta}`}`, ListadoLeadsSchema, { signal })
    },
    actualizar: (id, cambio) =>
      repetirTrasRenovar(() =>
        pedir(ruta(id), LeadSchema, { method: "PATCH", body: JSON.stringify(cambio) }),
      ),
    borrar: async (id) => {
      try {
        await repetirTrasRenovar(() => pedir(ruta(id), z.null(), { method: "DELETE" }))
      } catch (error) {
        // Ya no estaba: es lo que se pedía.
        if (!(error instanceof ErrorDelServidor && error.codigo === 404)) throw error
      }
    },
  }
}
