import type { ResumenSemanal } from "@alpha-omega/shared"

import { actividadSemanal, buscarClientes } from "./actividad-semanal"

type Cliente = ResumenSemanal["clientes"][number]

const semana = "2026-10-26"
const jueves = "2026-10-29"
const ficha = (clienteId: string, cambios: Partial<Cliente> = {}): Cliente => ({
  clienteId,
  nombre: "Ángel",
  apellidos: "Núñez",
  sesionesPrevistas: 3,
  sesionesEnviadas: 1,
  molestiasAbiertas: [],
  ejercicios: [],
  ...cambios,
})
const molestia: Cliente["molestiasAbiertas"][number] = {
  id: "m",
  sesionId: "s",
  zona: "hombro",
  intensidad: 5,
  nivel: "ambar",
  creadaEn: "2026-10-27T13:00:00Z",
}
const bajada: Cliente["ejercicios"][number] = {
  ejercicioId: "e",
  nombre: "Dominadas",
  mejorSerie: null,
  mejorSerieAnterior: null,
  comparacion: null,
  estado: "Baja",
  record: false,
}

it("suma las sesiones de los activos y cuenta personas una sola vez por motivo", () => {
  const mixto = ficha("mixto", {
    nombre: "Ricardo",
    molestiasAbiertas: [molestia, { ...molestia, id: "otra" }],
    ejercicios: [bajada, { ...bajada, ejercicioId: "otra" }],
  })
  const sinPlan = ficha("sinPlan", { sesionesPrevistas: 0, sesionesEnviadas: 0, nombre: "Berta" })
  const completo = ficha("completo", { sesionesEnviadas: 3 })
  const sinEnvios = ficha("sinEnvios", { sesionesEnviadas: 0, nombre: "Zoe" })
  const entrada = [mixto, sinEnvios, sinPlan, completo]
  const { previstas, enviadas, grupos } = actividadSemanal(entrada, semana, jueves)
  expect({ previstas, enviadas }).toEqual({ previstas: 9, enviadas: 4 })
  expect(grupos.todos.map((f) => f.cliente.clienteId)).toEqual([
    "sinPlan",
    "mixto",
    "sinEnvios",
    "completo",
  ])
  expect(grupos.avisos.map((f) => f.cliente.clienteId)).toEqual(["sinPlan", "mixto", "sinEnvios"])
  expect(grupos.pendientes.map((f) => f.cliente.clienteId)).toEqual(["mixto", "sinEnvios"])
  expect(grupos.plan.map((f) => f.cliente.clienteId)).toEqual(["sinPlan"])
  expect(grupos.envios.map((f) => f.cliente.clienteId)).toEqual(["sinEnvios"])
  expect(grupos.molestias.map((f) => f.cliente.clienteId)).toEqual(["mixto"])
  expect(grupos.descensos.map((f) => f.cliente.clienteId)).toEqual(["mixto"])
  expect(entrada.map((c) => c.clienteId)).toEqual(["mixto", "sinEnvios", "sinPlan", "completo"])
})

it("el primer envío se puede filtrar el lunes y solo genera aviso desde el miércoles", () => {
  const lista = [ficha("pendiente", { sesionesEnviadas: 0 })]
  const lunes = actividadSemanal(lista, semana, semana)
  expect(lunes.grupos.envios).toHaveLength(1)
  expect(lunes.grupos.avisos).toHaveLength(0)
  expect(actividadSemanal(lista, semana, "2026-10-27").grupos.avisos).toHaveLength(0)
  expect(actividadSemanal(lista, semana, "2026-10-28").grupos.avisos).toHaveLength(1)
})

it("sin sesiones en una semana anterior no supone falta de plan", () => {
  const lista = [ficha("sinPlan", { sesionesPrevistas: 0, sesionesEnviadas: 0 })]
  const pasado = actividadSemanal(lista, "2026-10-19", jueves)
  expect(pasado.grupos.plan).toHaveLength(0)
  expect(pasado.grupos.pendientes).toHaveLength(0)
  expect(pasado.grupos.avisos).toHaveLength(0)
  expect(pasado.previstas).toBe(0)
})

it("busca por apellidos y nombre en cualquier orden sin mezclar otros filtros", () => {
  const { grupos } = actividadSemanal(
    [ficha("a"), ficha("b", { molestiasAbiertas: [molestia] })],
    semana,
    jueves,
  )
  expect(buscarClientes(grupos.molestias, " nUnEz angEL ").map((f) => f.cliente.clienteId)).toEqual(
    ["b"],
  )
  expect(buscarClientes(grupos.todos, "  ")).toHaveLength(2)
  expect(buscarClientes(grupos.todos, " Nadie ")).toHaveLength(0)
})

it("separa a quien se queda sin plan el lunes, sin urgencia hasta el miércoles", () => {
  const lista = [
    ficha("domingo", { planHasta: "2026-11-01" }),
    ficha("lunes", { planHasta: "2026-11-02" }),
    // Un servidor anterior no lo dice.
    ficha("sinDato"),
    ficha("sinPlan", { sesionesPrevistas: 0, sesionesEnviadas: 0, planHasta: null }),
    // Su plan empieza la semana que viene: ya no hay que crearlo.
    ficha("preparado", { sesionesPrevistas: 0, sesionesEnviadas: 0, planHasta: "2026-11-20" }),
  ]
  const ids = (filas: { cliente: Cliente }[]) => filas.map((f) => f.cliente.clienteId)
  const alPrincipio = actividadSemanal(lista, semana, semana).grupos
  expect(ids(alPrincipio.acaban)).toEqual(["domingo"])
  expect(ids(alPrincipio.avisos)).toEqual(["sinPlan"])
  expect(ids(alPrincipio.plan)).toEqual(["sinPlan"])
  expect(ids(alPrincipio.todos.filter((f) => f.planPreparado))).toEqual(["preparado"])
  expect(ids(actividadSemanal(lista, semana, jueves).grupos.avisos)).toContain("domingo")
  expect(actividadSemanal(lista, "2026-10-19", jueves).grupos.acaban).toEqual([])
})
