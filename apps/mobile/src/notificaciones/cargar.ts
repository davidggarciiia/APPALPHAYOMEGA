import {
  ContadorNotificacionesSchema,
  PaginaNotificacionesEntrenadorSchema,
  type ListadoAvisosReserva,
  type ListadoAvisosSeguimiento,
  type ListadoNovedades,
  type UsuarioPublico,
} from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { listarUsuarios } from "../lib/api"
import { ErrorDeRed, ErrorDelServidor } from "../lib/http"
import { consultarAvisosReserva } from "./reservas"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import type { ApiEvolucionAvisos } from "../seguimiento/valoraciones-api"

export type BuzonCliente = {
  id: string
  nombre: string
  entrenamiento: ListadoNovedades
  seguimiento: ListadoAvisosSeguimiento
  /** Ausente si la API es anterior a las reservas. null si la consulta falló. */
  reservas?: ListadoAvisosReserva | null
}

export function contadoresEntrenamiento(listado: ListadoNovedades): {
  total: number
  sinLeer: number
} {
  const revisiones = listado.novedades.filter((novedad) => novedad.tipo === "sesion_revisada")
  return {
    total: Math.max(0, listado.total - revisiones.length),
    sinLeer: Math.max(0, listado.sinLeer - revisiones.filter((novedad) => !novedad.leidaEn).length),
  }
}

const RUTA = "/notificaciones/entrenador"

/** Un 404 de la primera petición permite convivir con una API anterior.
 * No se eluden errores de permiso ni se mezclan páginas de dos versiones. */
export async function contadorEntrenador(
  pedir: PeticionAutenticada,
  signal: AbortSignal,
): Promise<number | null> {
  try {
    return (await pedir(`${RUTA}/sin-leer`, ContadorNotificacionesSchema, { signal })).sinLeer
  } catch (error) {
    if (error instanceof ErrorDelServidor && error.codigo === 404) return null
    throw error
  }
}

async function porLotes(
  pedir: PeticionAutenticada,
  signal?: AbortSignal,
): Promise<BuzonCliente[] | null> {
  const buzones: BuzonCliente[] = []
  const recibidos = new Set<string>()
  let ruta = RUTA
  for (;;) {
    if (signal?.aborted) throw new Error("Consulta cancelada")
    try {
      const pagina = await pedir(ruta, PaginaNotificacionesEntrenadorSchema, { signal })
      for (const cliente of pagina.clientes) {
        if (recibidos.has(cliente.id)) throw new Error("Página de notificaciones repetida")
        recibidos.add(cliente.id)
        buzones.push(cliente)
      }
      if (!pagina.siguiente) return buzones
      ruta = `${RUTA}?despues=${encodeURIComponent(pagina.siguiente)}`
    } catch (error) {
      if (ruta === RUTA && error instanceof ErrorDelServidor && error.codigo === 404) return null
      throw error
    }
  }
}

export async function cargarNotificaciones(
  usuario: UsuarioPublico,
  pedir: PeticionAutenticada,
  api: Pick<ApiEntrenamiento, "novedades">,
  seguimiento: Pick<ApiEvolucionAvisos, "avisos">,
  signal?: AbortSignal,
): Promise<BuzonCliente[]> {
  if (signal?.aborted) throw new Error("Consulta cancelada")
  if (usuario.rol === "cliente") {
    const [entrenamiento, avisos, reservas] = await Promise.all([
      api.novedades(usuario.id, 0),
      seguimiento.avisos(usuario.id),
      consultarAvisosReserva(pedir, usuario.id, 0, signal).catch((error: unknown) => {
        if (error instanceof ErrorDelServidor && error.codigo === 404) return undefined
        if (
          error instanceof ErrorDeRed ||
          (error instanceof ErrorDelServidor && error.codigo >= 500)
        )
          return null
        throw error
      }),
    ])
    return [
      {
        id: usuario.id,
        nombre: [usuario.nombre, usuario.apellidos].filter(Boolean).join(" "),
        entrenamiento,
        seguimiento: avisos,
        reservas,
      },
    ]
  }
  if (usuario.rol !== "entrenador") return []
  const lotes = await porLotes(pedir, signal)
  if (lotes !== null) return lotes

  // Compatibilidad con la API anterior: solo cuatro clientes en paralelo.
  const clientes: { id: string; nombre: string; apellidos: string | null }[] = []
  let recibidos = 0
  for (;;) {
    if (signal?.aborted) throw new Error("Consulta cancelada")
    const pagina = await listarUsuarios(pedir, {
      rol: "cliente",
      limite: 100,
      desde: recibidos,
    })
    // El avance se mide con lo recibido de la API, no con lo que queda tras filtrar.
    recibidos += pagina.usuarios.length
    clientes.push(
      ...pagina.usuarios.filter(
        (cliente) => cliente.rol === "cliente" && cliente.estado !== "desactivado",
      ),
    )
    if (recibidos >= pagina.total) break
    if (pagina.usuarios.length === 0) throw new Error("Cartera incompleta")
  }
  const buzones: BuzonCliente[] = []
  for (let inicio = 0; inicio < clientes.length; inicio += 4) {
    if (signal?.aborted) throw new Error("Consulta cancelada")
    buzones.push(
      ...(await Promise.all(
        clientes.slice(inicio, inicio + 4).map(async (cliente) => {
          const [entrenamiento, avisos] = await Promise.all([
            api.novedades(cliente.id, 0),
            seguimiento.avisos(cliente.id),
          ])
          return {
            id: cliente.id,
            nombre: [cliente.nombre, cliente.apellidos].filter(Boolean).join(" "),
            entrenamiento,
            seguimiento: avisos,
          }
        }),
      )),
    )
  }
  return buzones
}
