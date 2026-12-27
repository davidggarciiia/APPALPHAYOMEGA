import {
  CLIENTES_POR_RESUMEN_AVISOS,
  MarcarBandejaSchema,
  NovedadesLeidasSchema,
  type AvisoReserva,
  type MarcarBandeja,
  type NovedadEntrenamiento,
} from "@alpha-omega/shared"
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

/** Cada lote responde al resumen que ha visto el entrenador. Ante un cambio
 * el servidor lo rechaza completo y la bandeja se recarga sin repetir el POST. */
function lotesDeLectura(clientes: BuzonCliente[]): MarcarBandeja[] {
  const elegidos: MarcarBandeja["clientes"] = []
  for (const { id, entrenamiento, seguimiento, reservas } of clientes) {
    if (seguimiento.total === undefined || reservas !== undefined)
      throw new Error("Formato de notificaciones distinto")
    comprobarDestinatario(id, entrenamiento.novedades)
    comprobarDestinatario(id, seguimiento.avisos)
    if (!entrenamiento.sinLeer && !seguimiento.sinLeer) continue
    const novedad = entrenamiento.novedades[0]
    const entrega = seguimiento.avisos[0]
    if ((entrenamiento.sinLeer && !novedad) || (seguimiento.sinLeer && !entrega))
      throw new Error("Falta la última notificación")
    elegidos.push({
      id,
      entrenamiento:
        entrenamiento.sinLeer && novedad
          ? { ultimaId: novedad.id, total: entrenamiento.total }
          : null,
      fotos:
        seguimiento.sinLeer && entrega ? { ultimaId: entrega.id, total: seguimiento.total } : null,
    })
  }
  const lotes: MarcarBandeja[] = []
  const limite = CLIENTES_POR_RESUMEN_AVISOS
  for (let i = 0; i < elegidos.length; i += limite) {
    lotes.push(MarcarBandejaSchema.parse({ clientes: elegidos.slice(i, i + limite) }))
  }
  return lotes
}

export async function marcarLeidas(
  clientes: BuzonCliente[],
  pedir: PeticionAutenticada,
  api: Pick<ApiEntrenamiento, "novedades" | "leerNovedades">,
  seguimiento: Pick<ApiEvolucionAvisos, "leerAvisos">,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return
  if (clientes.some((c) => c.seguimiento.total !== undefined)) {
    for (const lote of lotesDeLectura(clientes)) {
      if (signal.aborted) return
      await pedir("/notificaciones/entrenador/lecturas", NovedadesLeidasSchema, {
        method: "POST",
        body: JSON.stringify(lote),
        signal,
      })
    }
    return
  }

  // Los perfiles de cliente y las API que devuelven el listado completo
  // conservan la lectura por sesión, fotos y reservas.
  for (const cliente of clientes) {
    if (signal.aborted) return
    const fotos = cliente.seguimiento
    comprobarDestinatario(cliente.id, fotos.avisos)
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
