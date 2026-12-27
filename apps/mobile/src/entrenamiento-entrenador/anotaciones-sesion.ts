import type { ComentarioSesion, Molestia, ComparacionEjercicio } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import { leerComparacion } from "./comparacion-revision"

export type ApoyoRevision = {
  esperando?: boolean
  comentarios?: ComentarioSesion[]
  molestias?: Molestia[]
  comparacion?: { ejercicios: ComparacionEjercicio[] }
}

export function avisoDeApoyo(dato?: ApoyoRevision): string {
  return dato && !dato.esperando && (!dato.comentarios || !dato.molestias || !dato.comparacion)
    ? "No se pudieron cargar los comentarios, las molestias o la progresión."
    : ""
}

/** Un servidor anterior devuelve tres respuestas independientes. Una denegación
 * invalida la pantalla de inmediato, aunque otra lectura se quede esperando. */
export async function leerAnotaciones(
  api: ApiEntrenamiento,
  clienteId: string,
  sesionId: string,
  revision: number,
  signal: AbortSignal,
  sinAcceso: (causa: unknown) => void,
): Promise<ApoyoRevision> {
  const vigilar = async <T>(leer: () => Promise<T>): Promise<T> => {
    try {
      return await leer()
    } catch (causa) {
      if (!signal.aborted && (causa instanceof ErrorDeSesion || causa instanceof ErrorDePermiso))
        sinAcceso(causa)
      throw causa
    }
  }
  const [c, m, h] = await Promise.allSettled([
    vigilar(async () => {
      const { comentarios } = await api.comentarios(sesionId, signal)
      if (comentarios.some((x) => x.sesionId !== sesionId)) throw new ErrorDePermiso()
      return comentarios
    }),
    vigilar(async () => {
      const { molestias } = await api.molestias(clienteId, "todas", signal)
      if (molestias.some((x) => x.clienteId !== clienteId)) throw new ErrorDePermiso()
      return molestias.filter((x) => x.sesionId === sesionId)
    }),
    vigilar(() => leerComparacion(api, clienteId, sesionId, revision, signal)),
  ])
  return {
    comentarios: c.status === "fulfilled" ? c.value : undefined,
    molestias: m.status === "fulfilled" ? m.value : undefined,
    comparacion: h.status === "fulfilled" ? { ejercicios: h.value } : undefined,
  }
}
