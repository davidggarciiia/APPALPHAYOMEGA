import type { ListadoSesiones, SemanaPersonal } from "@alpha-omega/shared"
import { ErrorDePermiso, ErrorDeSesion } from "../lib/http"
import type { ApiEntrenamiento } from "./api"

type Fechas = Record<string, string>
type Vista = "semana" | "mes"

export function fechasDeInicio(
  inicios: NonNullable<SemanaPersonal["inicios"]>,
  vista: Vista,
): Fechas {
  return Object.fromEntries(
    Object.entries(inicios).map(([id, f]) => [
      id,
      vista === "mes" ? (f.inicio ?? f.actualizadoEn) : f.actualizadoEn,
    ]),
  )
}

export function exigirAcceso(respuestas: PromiseSettledResult<unknown>[]): void {
  for (const respuesta of respuestas)
    if (
      respuesta.status === "rejected" &&
      (respuesta.reason instanceof ErrorDeSesion || respuesta.reason instanceof ErrorDePermiso)
    )
      throw respuesta.reason
}

/** Solo cuando la API anterior no envía el resumen. Una caída de red no borra el último inicio conocido. */
export async function iniciosSinResumen(
  api: ApiEntrenamiento,
  pendientes: ListadoSesiones["sesiones"],
  vista: Vista,
  signal?: AbortSignal,
  anteriores: Fechas = {},
): Promise<Fechas> {
  const detalles = await Promise.allSettled(
    pendientes.map((s) => api.leerCliente(s.agenda.id, signal)),
  )
  exigirAcceso(detalles)
  const fechas: Fechas = {}
  for (const [n, detalle] of detalles.entries()) {
    const id = pendientes[n]!.agenda.id
    if (detalle.status === "rejected") {
      if (anteriores[id]) fechas[id] = anteriores[id]
      continue
    }
    const borrador = detalle.value.borrador
    if (!borrador) continue
    const { registro, actualizadoEn } = borrador
    if (registro.inicio || registro.checkin || registro.series.some((s) => s.hecha))
      fechas[id] = vista === "mes" ? (registro.inicio ?? actualizadoEn) : actualizadoEn
  }
  return fechas
}
