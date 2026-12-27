import { LIMITE_FICHA, type FichaDeUsuario, type ProgresionFuerza } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../../entrenamiento/api"
import { faltaDe } from "../../lib/errores"
import { ErrorDelServidor, ErrorDePermiso } from "../../lib/http"
import type { ApiSeguimiento } from "../../seguimiento/api"
import {
  esEjercicioDeProgresion,
  historialDelEjercicio,
  type SesionDelEjercicio,
} from "./progresion-modelo"

export type FuentesDeEjercicio = {
  clienteId: string
  ejercicioId: string
  api: Pick<ApiEntrenamiento, "resultados" | "progresionEjercicio">
  seguimiento: Pick<ApiSeguimiento, "fuerza">
  leerFicha: (signal?: AbortSignal) => Promise<FichaDeUsuario>
}
export type ProgresionLeida = {
  nombre: string
  fuerza?: ProgresionFuerza["ejercicios"][number]
  historial: SesionDelEjercicio[]
}
const nombreDe = ({ nombre, apellidos }: Pick<FichaDeUsuario, "nombre" | "apellidos">) =>
  [nombre, apellidos].filter(Boolean).join(" ")

export function accesoRetirado(error: unknown): boolean {
  return (
    !faltaDe(error, "").reintentable || (error instanceof ErrorDelServidor && error.codigo === 404)
  )
}

/** Una sola lectura cuando existe el detalle. El servidor antiguo carece de
 * esta ruta. Un error de red o de permiso no inicia una lectura más amplia. */
export async function leerProgresion(
  { clienteId, ejercicioId, api, seguimiento, leerFicha }: FuentesDeEjercicio,
  signal: AbortSignal,
  sinAcceso: (e: unknown) => void,
): Promise<ProgresionLeida> {
  if (api.progresionEjercicio) {
    try {
      const datos = await api.progresionEjercicio(clienteId, ejercicioId, signal)
      if (datos.cliente.id !== clienteId || datos.ejercicioId !== ejercicioId)
        throw new ErrorDePermiso()
      const resultados = datos.sesiones.map((s) => ({
        agenda: { fechaActual: s.fecha },
        resultado: {
          sesionId: s.sesionId,
          enviadoEn: s.enviadoEn,
          series: s.series,
          prescripcion: { ejercicios: s.ejercicios.map((e) => ({ ...e, indicaciones: null })) },
        },
      }))
      return {
        nombre: nombreDe(datos.cliente),
        fuerza:
          datos.nombre && datos.puntos.length
            ? { ejercicioId, nombre: datos.nombre, puntos: datos.puntos }
            : undefined,
        historial: historialDelEjercicio(resultados, ejercicioId),
      }
    } catch (causa) {
      if (signal.aborted || !(causa instanceof ErrorDelServidor) || causa.codigo !== 404)
        throw causa
    }
  }

  const lecturas = [
    leerFicha(signal),
    seguimiento.fuerza(clienteId, signal),
    api.resultados(clienteId, LIMITE_FICHA, signal),
  ] as const
  // Una denegación tardía debe invalidar la copia incluso si otra petición
  // anterior ya rechazó Promise.all por una interrupción de red.
  for (const p of lecturas)
    void p.catch((e: unknown) => {
      if (!signal.aborted && accesoRetirado(e)) sinAcceso(e)
    })
  const [ficha, fuerza, { resultados }] = await Promise.all(lecturas)
  if (ficha.id !== clienteId || resultados.some((r) => r.agenda.clienteId !== clienteId))
    throw new ErrorDePermiso()
  return {
    nombre: nombreDe(ficha),
    fuerza: esEjercicioDeProgresion(resultados, ejercicioId)
      ? fuerza.ejercicios.find((e) => e.ejercicioId === ejercicioId)
      : undefined,
    historial: historialDelEjercicio(resultados, ejercicioId),
  }
}
