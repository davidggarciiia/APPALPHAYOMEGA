import type { ResumenSemanal } from "@alpha-omega/shared"

import { normalizar } from "../lib/busqueda"
import { lunesDeSemana, sumarDias } from "../entrenamiento/fechas"

type Cliente = ResumenSemanal["clientes"][number]

export const nombreCliente = (cliente: { nombre: string; apellidos: string | null }): string =>
  [cliente.nombre, cliente.apellidos].filter(Boolean).join(" ")

export { normalizar } from "../lib/busqueda"

/**
 * El agregado ya contiene toda la semana. Calculamos los motivos una sola vez
 * por persona, fuera del orden alfabético y de las pulsaciones del buscador.
 */
export function actividadSemanal(
  clientes: Cliente[],
  semana: string,
  hoy: string,
): ActividadSemanal {
  const actual = semana === lunesDeSemana(hoy)
  const desdeMiercoles = hoy >= sumarDias(semana, 2)
  let previstas = 0
  let enviadas = 0
  const todos = clientes.map((cliente) => {
    previstas += cliente.sesionesPrevistas
    enviadas += cliente.sesionesEnviadas
    const nombre = nombreCliente(cliente)
    // En otra semana puede que todavía no fuera cliente.
    const semanaVacia = actual && cliente.sesionesPrevistas === 0 && cliente.sesionesEnviadas === 0
    // Sin entrenos esta semana, pero con otros más adelante: ya tiene el plan hecho.
    const planPreparado = semanaVacia && !!cliente.planHasta
    const sinPlan = semanaVacia && !planPreparado
    const sinEnvios = cliente.sesionesPrevistas > 0 && cliente.sesionesEnviadas === 0
    // Última semana con sesiones: el lunes se quedaría sin plan.
    const planAcaba =
      actual &&
      cliente.sesionesPrevistas > 0 &&
      !!cliente.planHasta &&
      cliente.planHasta < sumarDias(semana, 7)
    const conMolestias = cliente.molestiasAbiertas.length > 0
    // Se usa el estado del servicio. Una bajada aislada de carga no basta.
    const descenso = cliente.ejercicios.find((e) => e.estado === "Baja")
    return {
      cliente,
      nombre,
      busqueda: normalizar(nombre),
      sinPlan,
      planPreparado,
      sinEnvios,
      planAcaba,
      conMolestias,
      descenso,
      atencion:
        sinPlan || conMolestias || !!descenso || ((sinEnvios || planAcaba) && desdeMiercoles),
    }
  })
  todos.sort(
    (a, b) => Number(b.atencion) - Number(a.atencion) || a.nombre.localeCompare(b.nombre, "es"),
  )
  const grupos = {
    todos,
    avisos: todos.filter((f) => f.atencion),
    pendientes: todos.filter(({ cliente }) => cliente.sesionesEnviadas < cliente.sesionesPrevistas),
    plan: todos.filter((f) => f.sinPlan),
    acaban: todos.filter((f) => f.planAcaba),
    envios: todos.filter((f) => f.sinEnvios),
    molestias: todos.filter((f) => f.conMolestias),
    descensos: todos.filter((f) => f.descenso),
  }
  return { previstas, enviadas, grupos }
}

export type GrupoActividad =
  "todos" | "avisos" | "pendientes" | "plan" | "acaban" | "envios" | "molestias" | "descensos"

export type ActividadCliente = {
  cliente: Cliente
  nombre: string
  busqueda: string
  sinPlan: boolean
  planPreparado: boolean
  sinEnvios: boolean
  planAcaba: boolean
  conMolestias: boolean
  descenso: Cliente["ejercicios"][number] | undefined
  atencion: boolean
}

export type ActividadSemanal = {
  previstas: number
  enviadas: number
  grupos: Record<GrupoActividad, ActividadCliente[]>
}

export function buscarClientes(grupo: ActividadCliente[], texto: string): ActividadCliente[] {
  const terminos = normalizar(texto).split(/\s+/).filter(Boolean)
  if (terminos.length === 0) return grupo
  return grupo.filter((fila) => terminos.every((termino) => fila.busqueda.includes(termino)))
}
