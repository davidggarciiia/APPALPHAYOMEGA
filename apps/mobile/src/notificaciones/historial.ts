import type { AvisoSeguimiento, NovedadEntrenamiento } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import type { ApiEvolucionAvisos } from "../seguimiento/valoraciones-api"
import { comprobarDestinatario, type BuzonCliente } from "./cargar"

type VistaPrevia =
  | { canal: "entrenamiento"; aviso: NovedadEntrenamiento }
  | { canal: "seguimiento"; aviso: AvisoSeguimiento }

/** Compara las cabeceras de ambos canales sin alterar la fecha de orden del cliente. */
export function vistaPrevia(cliente: BuzonCliente): VistaPrevia | null {
  const entrenamiento = cliente.entrenamiento.novedades.find((n) => n.tipo !== "sesion_revisada")
  const foto = cliente.seguimiento.avisos[0]
  if (!foto) return entrenamiento ? { canal: "entrenamiento", aviso: entrenamiento } : null
  if (!entrenamiento) return { canal: "seguimiento", aviso: foto }
  const fotoPendiente = foto.vigente && !foto.leidoEn
  const entrenamientoPendiente = !entrenamiento.leidaEn
  const elegirFoto =
    fotoPendiente !== entrenamientoPendiente
      ? fotoPendiente
      : foto.vigente && Date.parse(foto.creadoEn) > Date.parse(entrenamiento.creadaEn)
  return elegirFoto
    ? { canal: "seguimiento", aviso: foto }
    : { canal: "entrenamiento", aviso: entrenamiento }
}

/** Las versiones previas ya incluían la primera página completa. Al desplegar
 * un resumen solo se consultan los canales con más de una entrada. */
export async function cargarHistorial(
  cliente: BuzonCliente,
  api: Pick<ApiEntrenamiento, "novedades">,
  seguimiento: Pick<ApiEvolucionAvisos, "avisos">,
  signal: AbortSignal,
): Promise<BuzonCliente> {
  const { id, entrenamiento, seguimiento: fotos } = cliente
  if (fotos.total === undefined) return cliente
  const [sesiones, entregas] = await Promise.all([
    entrenamiento.total > entrenamiento.novedades.length
      ? api.novedades(id, 0, signal)
      : entrenamiento,
    fotos.total > fotos.avisos.length ? seguimiento.avisos(id, signal) : fotos,
  ])
  comprobarDestinatario(id, sesiones.novedades)
  comprobarDestinatario(id, entregas.avisos)
  return { ...cliente, entrenamiento: sesiones, seguimiento: entregas }
}
