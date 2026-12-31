import type {
  PlanConPatron,
  ResumenSesion,
  RutinaGuardada,
  SesionEntrenador,
} from "@alpha-omega/shared"

import { ErrorDeHerramienta, ErrorDeLaApi, type ContextoIa } from "../herramienta.js"
import { porTandas } from "./ejercicios-por-nombre.js"

/** La API solo dice que algo no está: la IA necesita saber de dónde sale un id que valga. */
export async function siNoExiste<T>(peticion: Promise<T>, pista: string): Promise<T> {
  try {
    return await peticion
  } catch (error) {
    if (error instanceof ErrorDeLaApi && error.estado === 404) throw new ErrorDeHerramienta(pista)
    throw error
  }
}

export const leerPlan = (contexto: ContextoIa, id: string): Promise<PlanConPatron> =>
  siNoExiste(
    contexto.pedir("GET", `/entrenamiento/planes/${id}`),
    "No hay ningún plan con ese id. El plan_id sale de ver_cliente o de ver_plan.",
  )

export const leerRutina = (contexto: ContextoIa, id: string): Promise<RutinaGuardada> =>
  siNoExiste(
    contexto.pedir("GET", `/entrenamiento/rutinas/${id}`),
    "No hay ninguna rutina con ese id. El rutina_id sale de ver_rutinas.",
  )

export const leerSesion = (contexto: ContextoIa, id: string): Promise<SesionEntrenador> =>
  siNoExiste(
    contexto.pedir("GET", `/entrenamiento/sesiones/${id}?identificar=1`),
    "No hay ningún entreno con ese id. El sesion_id sale de ver_sesiones o de ver_cliente; si se ha sustituido el plan, sus entrenos ya no están.",
  )

/** La agenda no dice cuáles ha empezado ya el cliente: hay que mirar cada una sin enviar. */
export async function leerEmpezadas(
  contexto: ContextoIa,
  sesiones: readonly ResumenSesion[],
): Promise<Set<string>> {
  const leidas = await porTandas(
    sesiones.filter((s) => !s.enviadoEn),
    (s) => leerSesion(contexto, s.agenda.id),
  )
  return new Set(leidas.filter((s) => !s.permiteAjuste).map((s) => s.agenda.id))
}
