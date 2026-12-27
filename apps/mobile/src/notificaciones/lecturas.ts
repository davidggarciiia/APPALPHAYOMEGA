import type { AvisoReserva, NovedadEntrenamiento } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import type { ApiEvolucionAvisos } from "../seguimiento/valoraciones-api"
import { comprobarDestinatario, type BuzonCliente } from "./cargar"
import { consultarAvisosReserva, leerAvisoReserva } from "./reservas"

/** El contador incluye páginas anteriores. Solo se piden si quedan lecturas
 * fuera de la primera y únicamente al pulsar «Marcar todo como leído». */
async function pendientes<T extends NovedadEntrenamiento | AvisoReserva>(
  clienteId: string,
  primera: T[],
  { total, sinLeer }: { total: number; sinLeer: number },
  cargar: (desde: number) => Promise<T[]>,
  signal: AbortSignal,
): Promise<T[]> {
  const sinConfirmar = new Map<string, T>()
  let desplazamiento = 0
  let pagina = primera
  while (sinConfirmar.size < sinLeer) {
    for (const aviso of pagina) {
      if (aviso.clienteId !== clienteId) throw new Error("Aviso no disponible")
      if (!aviso.leidaEn && aviso.tipo !== "sesion_revisada") sinConfirmar.set(aviso.id, aviso)
    }
    desplazamiento += pagina.length
    if (desplazamiento >= total || sinConfirmar.size >= sinLeer) break
    if (!pagina.length || signal.aborted) throw new Error("Página de avisos no disponible")
    pagina = await cargar(desplazamiento)
  }
  return [...sinConfirmar.values()]
}

export async function marcarLeidas(
  clientes: BuzonCliente[],
  pedir: PeticionAutenticada,
  api: Pick<ApiEntrenamiento, "novedades" | "leerNovedades">,
  seguimiento: Pick<ApiEvolucionAvisos, "avisos" | "leerAvisos">,
  signal: AbortSignal,
): Promise<void> {
  for (const cliente of clientes) {
    if (signal.aborted) return
    // Un resumen puede empezar por una foto ya leída y ocultar otras pendientes.
    // Ampliar solo ese canal cuando la muestra no contenga todos los avisos activos.
    const muestra = cliente.seguimiento
    const incluirAnteriores =
      (muestra.total ?? 0) > muestra.avisos.length &&
      muestra.sinLeer > muestra.avisos.filter((a) => a.vigente && !a.leidoEn).length
    const fotos = incluirAnteriores ? await seguimiento.avisos(cliente.id, signal) : muestra
    comprobarDestinatario(cliente.id, fotos.avisos)
    if (signal.aborted) return
    const avisoIds = fotos.avisos
      .filter((aviso) => aviso.vigente && aviso.leidoEn === null)
      .map((aviso) => aviso.id)
    for (let i = 0; i < avisoIds.length; i += 50) {
      if (signal.aborted) return
      await seguimiento.leerAvisos(cliente.id, avisoIds.slice(i, i + 50))
    }

    const novedades = await pendientes(
      cliente.id,
      cliente.entrenamiento.novedades,
      cliente.entrenamiento,
      async (desde) => (await api.novedades(cliente.id, desde, signal)).novedades,
      signal,
    )
    const porSesion = new Map<string, string[]>()
    for (const novedad of novedades) {
      const ids = porSesion.get(novedad.sesionId) ?? []
      ids.push(novedad.id)
      porSesion.set(novedad.sesionId, ids)
    }
    for (const [sesionId, ids] of porSesion) {
      for (let i = 0; i < ids.length; i += 100) {
        if (signal.aborted) return
        await api.leerNovedades(sesionId, { novedadIds: ids.slice(i, i + 100) })
      }
    }

    if (!cliente.reservas || signal.aborted) continue
    const reservas = await pendientes(
      cliente.id,
      cliente.reservas.avisos,
      cliente.reservas,
      async (desde) => (await consultarAvisosReserva(pedir, cliente.id, desde, signal)).avisos,
      signal,
    )
    for (const aviso of reservas) {
      if (signal.aborted) return
      await leerAvisoReserva(pedir, aviso)
    }
  }
}
