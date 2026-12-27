import {
  ListadoSesionesSchema,
  PlanVigenteSchema,
  PrescripcionSchema,
  type ListadoSesiones,
  type PautaSemanal,
} from "@alpha-omega/shared"
import { z } from "zod"
import { ErrorDePermiso, ErrorDeSesion, ErrorDelServidor } from "../../lib/http"
import { faltaDe } from "../../lib/errores"
import type { ApiEntrenamiento } from "../api"
import { sumarDias } from "../fechas"

// Mismo formato que las descargas anteriores. No se guarda el borrador privado aquí.
export const CopiaDelPlanSchema = z.object({
  listado: ListadoSesionesSchema,
  prescripciones: z.record(z.string(), PrescripcionSchema),
  plan: PlanVigenteSchema.nullable(),
  empezadas: z.record(z.string(), z.boolean()).optional(),
})
export type CopiaDelPlan = z.infer<typeof CopiaDelPlanSchema>

export function coincideListado(
  listado: ListadoSesiones,
  clienteId: string,
  semana: string,
): boolean {
  const fin = sumarDias(semana, 7)
  return listado.sesiones.every(
    ({ agenda }) =>
      agenda.clienteId === clienteId && agenda.fechaActual >= semana && agenda.fechaActual < fin,
  )
}

function paraGuardar({ plan, sesiones }: PautaSemanal): CopiaDelPlan {
  return {
    plan,
    listado: {
      total: sesiones.length,
      sesiones: sesiones.map(({ agenda, enviadoEn, prescripcion }) => ({
        agenda,
        enviadoEn,
        nombre: prescripcion.nombre,
      })),
    },
    prescripciones: Object.fromEntries(sesiones.map((s) => [s.agenda.id, s.prescripcion])),
    empezadas: Object.fromEntries(
      sesiones.filter((s) => s.empezada).map((s) => [s.agenda.id, true]),
    ),
  }
}

export function sinAcceso(error: unknown): boolean {
  return (
    error instanceof ErrorDeSesion ||
    error instanceof ErrorDePermiso ||
    (error instanceof ErrorDelServidor && error.codigo === 404) ||
    !faltaDe(error, "").reintentable
  )
}

// Una caída de red parcial espera el resto para detectar una denegación.
// Una denegación interrumpe el grupo sin esperar las lecturas lentas.
async function proteger<T>(peticion: T | Promise<T>): Promise<PromiseSettledResult<T>> {
  try {
    return { status: "fulfilled", value: await peticion }
  } catch (reason) {
    if (sinAcceso(reason)) throw reason
    return { status: "rejected", reason }
  }
}

// Dura lo mismo que el cliente HTTP de la pantalla. No contiene respuestas ni
// identidades. Al cambiar de sesión o volver al plan se negocia de nuevo.
const sinPautaConjunta = new WeakSet<ApiEntrenamiento>()

export async function leerPauta(
  api: ApiEntrenamiento,
  clienteId: string,
  semana: string,
  signal: AbortSignal,
): Promise<CopiaDelPlan> {
  const consultar = sinPautaConjunta.has(api) ? undefined : api.pautaSemanal
  const datos = await consultar?.(clienteId, semana, signal)
  if (datos && "sesiones" in datos) {
    if (datos.clienteId !== clienteId || datos.semana !== semana) throw new ErrorDePermiso()
    return paraGuardar(datos)
  }
  // El servidor anterior ignora Prefer y devuelve el bloque. Se reutiliza su respuesta.
  if (signal.aborted) throw new Error("Lectura cancelada")
  if (datos) sinPautaConjunta.add(api)
  const [agenda, bloque] = await Promise.all([
    proteger(api.semana(clienteId, semana, signal)),
    proteger(datos ?? api.plan(clienteId, semana, signal)),
  ])
  if (agenda.status === "rejected") throw agenda.reason
  if (bloque.status === "rejected") throw bloque.reason
  const listado = agenda.value
  if (!coincideListado(listado, clienteId, semana)) throw new ErrorDePermiso()
  if (signal.aborted) throw new Error("Lectura cancelada")
  const detalles = await Promise.all(
    listado.sesiones.map((s) => proteger(api.leerCliente(s.agenda.id, signal))),
  )
  const sesiones = detalles.map((r, i) => {
    if (r.status === "rejected") throw r.reason
    const s = r.value
    const resumen = listado.sesiones[i]!
    if (s.agenda.clienteId !== clienteId || s.agenda.id !== resumen.agenda.id)
      throw new ErrorDePermiso()
    const registro = s.borrador?.registro
    const enviada = s.enviadoEn ?? resumen.enviadoEn
    return {
      agenda: resumen.agenda,
      enviadoEn: enviada,
      prescripcion: s.prescripcion,
      empezada:
        !enviada &&
        Boolean(
          registro?.checkin || registro?.inicio || registro?.series.some((serie) => serie.hecha),
        ),
    }
  })
  return paraGuardar({ plan: bloque.value.plan, sesiones, clienteId, semana })
}
