import type { Anterior, GrupoMuscular, SesionCliente } from "@alpha-omega/shared"
import type { ApiDeCatalogo } from "../catalogo-ejercicios/api"
import { ErrorDelServidor } from "../lib/http"
import type { ApiEntrenamiento } from "./api"
import { cargarSugerenciasDeProgresion } from "./progresion-cliente"

type Apoyo = {
  anteriores: ReadonlyMap<string, Anterior>
  sugerencias: ReadonlyMap<string, number>
  zonas: ReadonlyMap<string, GrupoMuscular>
}
export const SIN_APOYO: Apoyo = { anteriores: new Map(), sugerencias: new Map(), zonas: new Map() }

/** Estas referencias no participan en el guardado. Un fallo no debe bloquear el entrenamiento. */
export async function leerApoyo(
  api: Pick<ApiEntrenamiento, "apoyo" | "anteriores" | "resultados">,
  catalogo: Pick<ApiDeCatalogo, "leer">,
  sesion: SesionCliente,
  signal: AbortSignal,
): Promise<Apoyo> {
  const { agenda, prescripcion } = sesion
  if (signal.aborted || sesion.enviadoEn) return SIN_APOYO
  const anteriores = new Map<string, Anterior>()
  const sugerencias = new Map<string, number>()
  const zonas = new Map<string, GrupoMuscular>()
  if (api.apoyo) {
    try {
      const datos = await api.apoyo(agenda.id, signal)
      if (
        signal.aborted ||
        datos.sesionId !== agenda.id ||
        datos.revisionPrescripcion !== sesion.revisionPrescripcion ||
        datos.fechaActual !== agenda.fechaActual
      )
        return SIN_APOYO
      const prescritos = new Map(prescripcion.ejercicios.map((e) => [e.id, e.ejercicioId]))
      for (const fila of datos.ejercicios) {
        const id = fila.ejercicioPrescritoId
        if (prescritos.get(id) !== fila.ejercicioId) continue
        if (fila.anterior && fila.anterior.ejercicioId === fila.ejercicioId)
          anteriores.set(id, fila.anterior)
        if (fila.incrementoKg !== undefined) sugerencias.set(id, fila.incrementoKg)
        if (fila.grupoPrincipal) zonas.set(fila.ejercicioId, fila.grupoPrincipal)
      }
      return { anteriores, sugerencias, zonas }
    } catch (error) {
      if (signal.aborted || !(error instanceof ErrorDelServidor) || error.codigo !== 404)
        return SIN_APOYO
    }
  }
  // Un servidor sin la ruta nueva conserva el contrato anterior. Ese contrato agrupa
  // por catálogo, por lo que nunca permite atribuir una marca a dos apariciones.
  const [listado, previas] = await Promise.all([
    api.anteriores(agenda.id).catch(() => null),
    cargarSugerenciasDeProgresion(api, catalogo, sesion).catch(() => SIN_APOYO.sugerencias),
  ])
  if (signal.aborted) return SIN_APOYO
  for (const anterior of listado?.anteriores ?? []) {
    const coincidencias = prescripcion.ejercicios.filter(
      (e) => e.ejercicioId === anterior.ejercicioId,
    )
    if (coincidencias.length === 1) anteriores.set(coincidencias[0]!.id, anterior)
  }
  return { anteriores, sugerencias: previas, zonas }
}
