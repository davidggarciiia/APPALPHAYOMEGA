import { z } from "zod"
import { ErrorDeRed, ErrorDeSesion, pedirJson } from "./http"

export type PeticionAutenticada = <T>(
  ruta: string,
  esquema: z.ZodType<T>,
  opciones?: RequestInit,
  limiteMs?: number,
) => Promise<T>

type Renovacion = {
  renovar: () => Promise<string>
  epoca: () => number
  revocada?: (tokenRechazado: string) => Promise<void>
}

function permiteReintento(opciones: RequestInit): boolean {
  if (["GET", "HEAD"].includes((opciones.method ?? "GET").toUpperCase())) return true
  if (typeof opciones.body !== "string") return false
  try {
    return z.object({ operacionId: z.uuid() }).safeParse(JSON.parse(opciones.body)).success
  } catch {
    return false
  }
}

// La renovación es compartida. Desmontar una pantalla solo retira su espera,
// sin abortar la actualización de la cuenta que pueden necesitar otras rutas.
function esperarRespuesta(promesa: Promise<string>, signal?: AbortSignal | null): Promise<string> {
  if (!signal) return promesa
  return new Promise((resolver, rechazar) => {
    const cancelar = () => {
      signal.removeEventListener("abort", cancelar)
      rechazar(new ErrorDeRed("Petición cancelada"))
    }
    signal.addEventListener("abort", cancelar)
    if (signal.aborted) cancelar()
    void promesa.then(
      (valor) => {
        signal.removeEventListener("abort", cancelar)
        resolver(valor)
      },
      (error: unknown) => {
        signal.removeEventListener("abort", cancelar)
        rechazar(error)
      },
    )
  })
}

/** La renovación pertenece a la sesión. Este transporte no persiste credenciales. */
export function crearPeticionAutenticada(
  leerToken: () => string | null,
  renovacion?: Renovacion,
): PeticionAutenticada {
  let enVuelo: Promise<string> | null = null
  const renovar = (signal?: AbortSignal | null): Promise<string> => {
    if (!renovacion) return Promise.reject(new ErrorDeSesion("Sin sesión"))
    enVuelo ??= renovacion.renovar().finally(() => {
      enVuelo = null
    })
    return esperarRespuesta(enVuelo, signal)
  }
  return async <T>(
    ruta: string,
    esquema: z.ZodType<T>,
    opciones: RequestInit = {},
    limiteMs?: number,
  ): Promise<T> => {
    const epoca = renovacion?.epoca()
    const comprobar = (causa?: unknown): void => {
      if (epoca !== renovacion?.epoca()) throw new ErrorDeSesion("La sesión ha cambiado")
      // Conserva el motivo si el transporte sí entregó la cancelación.
      if (opciones.signal?.aborted)
        throw causa instanceof ErrorDeRed ? causa : new ErrorDeRed("Petición cancelada")
    }
    comprobar()
    let token = leerToken()
    if (!token) token = await renovar(opciones.signal)
    comprobar()
    const intentar = async (actual: string): Promise<T> => {
      const headers = new Headers(opciones.headers)
      headers.set("Authorization", `Bearer ${actual}`)
      const resultado = await pedirJson(ruta, esquema, { ...opciones, headers }, limiteMs)
      comprobar()
      return resultado
    }
    try {
      return await intentar(token)
    } catch (error) {
      comprobar(error)
      if (!(error instanceof ErrorDeSesion) || !renovacion) throw error
      const vigente = leerToken()
      const nuevo = vigente && vigente !== token ? vigente : await renovar(opciones.signal)
      comprobar()
      if (!permiteReintento(opciones))
        throw new Error("Acceso renovado. Reintenta la acción para confirmarla.")
      try {
        return await intentar(nuevo)
      } catch (reintento) {
        comprobar(reintento)
        if (reintento instanceof ErrorDeSesion) await renovacion.revocada?.(nuevo)
        throw reintento
      }
    }
  }
}
