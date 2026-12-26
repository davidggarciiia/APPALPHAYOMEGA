import {
  AvisoReservaSchema,
  ListadoAvisosReservaSchema,
  type AvisoReserva,
  type ListadoAvisosReserva,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"

export async function consultarAvisosReserva(
  pedir: PeticionAutenticada,
  clienteId: string,
  desde: number,
  signal?: AbortSignal,
): Promise<ListadoAvisosReserva> {
  const lista = await pedir(
    `/reservas/clientes/${encodeURIComponent(clienteId)}/avisos?limite=8&desplazamiento=${desde}`,
    ListadoAvisosReservaSchema,
    { signal },
  )
  if (lista.avisos.some((aviso) => aviso.clienteId !== clienteId))
    throw new Error("Aviso de reserva no disponible")
  return lista
}

export async function leerAvisoReserva(
  pedir: PeticionAutenticada,
  aviso: AvisoReserva,
): Promise<AvisoReserva> {
  const leido = await pedir(
    `/reservas/avisos/${encodeURIComponent(aviso.id)}/lectura`,
    AvisoReservaSchema,
    { method: "PATCH" },
  )
  if (
    !leido.leidaEn ||
    leido.id !== aviso.id ||
    leido.clienteId !== aviso.clienteId ||
    leido.reservaId !== aviso.reservaId
  )
    throw new Error("Lectura de reserva no confirmada")
  return leido
}
