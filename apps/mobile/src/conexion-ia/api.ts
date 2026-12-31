import { z } from "zod"
import { ConexionesIaSchema, type ConexionesIa } from "@alpha-omega/shared"

import { repetirTrasRenovar } from "../leads/api"
import { ErrorDelServidor } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export type ApiConexiones = {
  leer: (signal?: AbortSignal) => Promise<ConexionesIa>
  desconectar: (id: string) => Promise<void>
}

export function crearApiConexiones(pedir: PeticionAutenticada): ApiConexiones {
  return {
    leer: (signal) => pedir("/conexiones-ia", ConexionesIaSchema, { signal }),
    desconectar: async (id) => {
      const ruta = `/conexiones-ia/${encodeURIComponent(id)}`
      try {
        await repetirTrasRenovar(() => pedir(ruta, z.null(), { method: "DELETE" }))
      } catch (error) {
        // Ya no estaba: es lo que se pedía.
        if (!(error instanceof ErrorDelServidor && error.codigo === 404)) throw error
      }
    },
  }
}
