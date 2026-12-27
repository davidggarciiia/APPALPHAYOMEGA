import type { ResumenMedidas } from "@alpha-omega/shared"
import { ErrorDelServidor } from "../lib/http"
import type { ApiSeguimiento } from "./api"

type Fuente = Pick<ApiSeguimiento, "medidas" | "resumenMedidas" | "cinturaDia">

/** El servidor anterior no conoce estas rutas. Un 401, 403 o fallo de red nunca activa otra consulta. */
function rutaAnterior(causa: unknown, signal?: AbortSignal): boolean {
  return !signal?.aborted && causa instanceof ErrorDelServidor && causa.codigo === 404
}

export async function leerResumenMedidas(
  api: Fuente,
  clienteId: string,
  signal?: AbortSignal,
): Promise<ResumenMedidas> {
  if (api.resumenMedidas) {
    try {
      return await api.resumenMedidas(clienteId, signal)
    } catch (causa) {
      if (!rutaAnterior(causa, signal)) throw causa
    }
  }
  const { medidas } = await api.medidas(clienteId, signal)
  const pesos = medidas.filter((m) => m.pesoKg !== null)
  return {
    hayMedidas: medidas.length > 0,
    variacionPesoKg:
      pesos.length > 1 ? Number((pesos.at(-1)!.pesoKg! - pesos[0]!.pesoKg!).toFixed(1)) : null,
  }
}

export async function leerCinturaDia(
  api: Fuente,
  clienteId: string,
  fecha: string,
  signal?: AbortSignal,
): Promise<number | null> {
  if (api.cinturaDia) {
    try {
      return (await api.cinturaDia(clienteId, fecha, signal)).cinturaCm
    } catch (causa) {
      if (!rutaAnterior(causa, signal)) throw causa
    }
  }
  const { medidas } = await api.medidas(clienteId, signal)
  for (let i = medidas.length - 1; i >= 0; i--) {
    const medida = medidas[i]!
    if (medida.fecha === fecha && medida.cinturaCm !== null) return medida.cinturaCm
  }
  return null
}
