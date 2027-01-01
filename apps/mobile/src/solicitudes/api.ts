import {
  AceptarSolicitudEntrenoSchema,
  ListadoSolicitudesEntrenoSchema,
  MisBonosSchema,
  PedirEntrenoSchema,
  RechazarSolicitudEntrenoSchema,
  ReservaSchema,
  SolicitudEntrenoSchema,
  type AceptarSolicitudEntreno,
  type ListadoSolicitudesEntreno,
  type MisBonos,
  type PedirEntreno,
  type Reserva,
  type SolicitudEntreno,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export type ApiSolicitudes = {
  mias: (signal?: AbortSignal) => Promise<MisBonos>
  pedir: (datos: PedirEntreno) => Promise<SolicitudEntreno>
  retirar: (id: string) => Promise<SolicitudEntreno>
  pendientes: (signal?: AbortSignal) => Promise<ListadoSolicitudesEntreno>
  aceptar: (id: string, datos: AceptarSolicitudEntreno) => Promise<Reserva>
  rechazar: (id: string, respuesta: string | null) => Promise<SolicitudEntreno>
}

const una = (id: string, accion: string) =>
  `/solicitudes-entreno/${encodeURIComponent(id)}/${accion}`
const enviar = (method: "POST" | "PATCH", datos: unknown) => ({
  method,
  body: JSON.stringify(datos),
})

export function crearApiSolicitudes(pedir: PeticionAutenticada): ApiSolicitudes {
  return {
    mias: (signal) => pedir("/solicitudes-entreno/mias", MisBonosSchema, { signal }),
    pedir: (datos) =>
      pedir(
        "/solicitudes-entreno",
        SolicitudEntrenoSchema,
        enviar("POST", PedirEntrenoSchema.parse(datos)),
      ),
    retirar: (id) => pedir(una(id, "retirada"), SolicitudEntrenoSchema, enviar("PATCH", {})),
    pendientes: (signal) =>
      pedir("/solicitudes-entreno", ListadoSolicitudesEntrenoSchema, { signal }),
    aceptar: (id, datos) =>
      pedir(
        una(id, "aceptacion"),
        ReservaSchema,
        enviar("PATCH", AceptarSolicitudEntrenoSchema.parse(datos)),
      ),
    rechazar: (id, respuesta) =>
      pedir(
        una(id, "rechazo"),
        SolicitudEntrenoSchema,
        enviar("PATCH", RechazarSolicitudEntrenoSchema.parse({ respuesta })),
      ),
  }
}
