import type { Anterior, Checkin, GrupoMuscular, SesionCliente } from "@alpha-omega/shared"
import { ErrorDelServidor } from "../lib/http"
import type { ApiEntrenamiento } from "./api"
import { ejerciciosUnicos, historialPorEjercicio, type Historial } from "./historial-ejercicio"
import { proponerPersonal, type PropuestaPersonal } from "./sesion/progreso-personal"
import { propuestaDeHoy, type Propuesta } from "./sesion/propuesta-carga"

type Apoyo = {
  anteriores: ReadonlyMap<string, Anterior>
  /** Por ejercicio prescrito: el peso que toca hoy. */
  propuestas: ReadonlyMap<string, Propuesta>
  zonas: ReadonlyMap<string, GrupoMuscular>
}
export const SIN_APOYO: Apoyo = { anteriores: new Map(), propuestas: new Map(), zonas: new Map() }
export const SIN_HISTORIAL: Historial = new Map()

// Seis semanas a cuatro días por semana, en una sola página.
const LIMITE_HISTORIAL = 24

export async function leerHistorial(
  api: Pick<ApiEntrenamiento, "resultados">,
  clienteId: string,
  sesionId: string,
  signal: AbortSignal,
): Promise<Historial> {
  if (signal.aborted) return SIN_HISTORIAL
  const datos = await api.resultados(clienteId, LIMITE_HISTORIAL, signal)
  return signal.aborted ? SIN_HISTORIAL : historialPorEjercicio(datos, clienteId, sesionId)
}

export type PropuestaDeRegistro = Propuesta | PropuestaPersonal

export function propuestasDeHoy(
  { agenda, prescripcion }: SesionCliente,
  apoyo: Apoyo,
  historial: Historial,
  checkin?: Checkin | null,
): ReadonlyMap<string, PropuestaDeRegistro> {
  const propuestas = new Map<string, PropuestaDeRegistro>(apoyo.propuestas)
  for (const ejercicio of ejerciciosUnicos(prescripcion.ejercicios)) {
    const sesiones = historial.get(ejercicio.ejercicioId)
    if (!sesiones?.length) continue
    const propuesta = proponerPersonal({
      ejercicio,
      historial: sesiones,
      hoy: agenda.fechaActual,
      ajustes: prescripcion.fase?.ajustes,
      checkin,
    })
    if (propuesta) propuestas.set(ejercicio.id, propuesta)
    else propuestas.delete(ejercicio.id)
  }
  // La regla antigua no conoce la respuesta de hoy.
  if (checkin?.molestia === "dolor")
    for (const [id, propuesta] of propuestas) if (propuesta.tipo === "sube") propuestas.delete(id)
  return propuestas
}

function propuestasDe(
  { agenda, prescripcion }: SesionCliente,
  anteriores: ReadonlyMap<string, Anterior>,
): Apoyo["propuestas"] {
  return new Map(
    prescripcion.ejercicios.flatMap((e) => {
      const propuesta = propuestaDeHoy(
        e,
        anteriores.get(e.id),
        agenda.fechaActual,
        prescripcion.fase?.ajustes,
      )
      return propuesta ? [[e.id, propuesta] as const] : []
    }),
  )
}

/** Estas referencias no participan en el guardado. Un fallo no debe bloquear el entrenamiento. */
export async function leerApoyo(
  api: Pick<ApiEntrenamiento, "apoyo" | "anteriores">,
  sesion: SesionCliente,
  signal: AbortSignal,
): Promise<Apoyo> {
  const { agenda, prescripcion } = sesion
  if (signal.aborted || sesion.enviadoEn) return SIN_APOYO
  const anteriores = new Map<string, Anterior>()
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
        if (fila.grupoPrincipal) zonas.set(fila.ejercicioId, fila.grupoPrincipal)
      }
      return { anteriores, propuestas: propuestasDe(sesion, anteriores), zonas }
    } catch (error) {
      if (signal.aborted || !(error instanceof ErrorDelServidor) || error.codigo !== 404)
        return SIN_APOYO
    }
  }
  // Un servidor sin la ruta nueva conserva el contrato anterior. Ese contrato agrupa
  // por catálogo, por lo que nunca permite atribuir una marca a dos apariciones.
  const listado = await api.anteriores(agenda.id).catch(() => null)
  if (signal.aborted) return SIN_APOYO
  for (const anterior of listado?.anteriores ?? []) {
    const coincidencias = prescripcion.ejercicios.filter(
      (e) => e.ejercicioId === anterior.ejercicioId,
    )
    if (coincidencias.length === 1) anteriores.set(coincidencias[0]!.id, anterior)
  }
  return { anteriores, propuestas: propuestasDe(sesion, anteriores), zonas }
}
