import { randomUUID } from "expo-crypto"
import { copiarPatron, nombreDeCopia } from "./reutilizar-rutina"
import { useMemo } from "react"
import {
  EditarRutinaSchema,
  GuardarRutinaSchema,
  RutinaGuardadaSchema,
  ListadoRutinasSchema,
  ResumenRutinasSchema,
  PREFERENCIA_RUTINAS,
  type ResumenRutinas,
  type ResumenRutina,
  type EditarRutina,
  type GuardarRutina,
  type RutinaGuardada,
  type ListadoRutinas,
} from "@alpha-omega/shared"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { useSesion } from "../sesion"

export type FilaRutina = ResumenRutina | RutinaGuardada
export type PaginaRutinas = ResumenRutinas | ListadoRutinas
const PaginaRutinasSchema = ResumenRutinasSchema.or(ListadoRutinasSchema)

export type ApiRutinas = {
  listar: (buscar: string, desplazamiento: number, signal?: AbortSignal) => Promise<PaginaRutinas>
  leer: (id: string, signal?: AbortSignal) => Promise<RutinaGuardada>
  crear: (datos: GuardarRutina) => Promise<RutinaGuardada>
  editar: (id: string, datos: EditarRutina) => Promise<RutinaGuardada>
}
export function crearApiRutinas(pedir: PeticionAutenticada): ApiRutinas {
  return {
    listar: (buscar, desplazamiento, signal) =>
      pedir(
        `/entrenamiento/rutinas?buscar=${encodeURIComponent(buscar)}&limite=10&desplazamiento=${desplazamiento}`,
        PaginaRutinasSchema,
        { headers: { Prefer: PREFERENCIA_RUTINAS }, signal },
      ),
    leer: (id, signal) =>
      pedir(`/entrenamiento/rutinas/${encodeURIComponent(id)}`, RutinaGuardadaSchema, { signal }),
    crear: (datos) =>
      pedir("/entrenamiento/rutinas", RutinaGuardadaSchema, {
        method: "POST",
        body: JSON.stringify(GuardarRutinaSchema.parse(datos)),
      }),
    editar: (id, datos) =>
      pedir(`/entrenamiento/rutinas/${encodeURIComponent(id)}`, RutinaGuardadaSchema, {
        method: "PATCH",
        body: JSON.stringify(EditarRutinaSchema.parse(datos)),
      }),
  }
}

/**
 * Duplica una rutina con las llamadas que ya hay: lee la original y crea otra con
 * «(copia)» en el nombre. El servidor no tiene un «duplicar» propio; la copia es una
 * rutina nueva (revisión 0) y la original no se toca.
 */
export async function duplicarRutina(
  api: ApiRutinas,
  id: string,
  revision?: number,
): Promise<RutinaGuardada> {
  const original = await api.leer(id)
  comprobarRutina(original, id, revision)
  return api.crear({
    nombre: nombreDeCopia(original.nombre),
    patron: copiarPatron(original.patron, randomUUID),
  })
}

export function useRutinas(): ApiRutinas {
  const { pedir } = useSesion()
  return useMemo(() => crearApiRutinas(pedir), [pedir])
}

export class RutinaModificada extends Error {
  constructor() {
    super("La plantilla ha cambiado. Revisa la versión actual antes de continuar.")
  }
}
function comprobarRutina(rutina: RutinaGuardada, id: string, revision?: number): void {
  if (rutina.id !== id || (revision !== undefined && rutina.revision !== revision))
    throw new RutinaModificada()
}

/** Si responde una versión anterior, la lista ya contenía el documento. */
export async function detallePlantilla(
  api: ApiRutinas,
  fila: FilaRutina,
  signal?: AbortSignal,
): Promise<RutinaGuardada> {
  if ("patron" in fila) return fila
  const rutina = await api.leer(fila.id, signal)
  comprobarRutina(rutina, fila.id, fila.revision)
  return rutina
}
