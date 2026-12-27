import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { crearApiReservas } from "./api"
const id = "31234567-0000-4000-8000-000000000000"
const periodo = { desde: "2026-12-28", hasta: "2027-01-03" }

it("recupera todas las páginas de la semana sin mezclar al cliente con la agenda global", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ reservas: [{ id: "A", clienteId: id }], total: 2 })
    .mockResolvedValueOnce({ reservas: [{ id: "B", clienteId: id }], total: 2 })
    .mockResolvedValueOnce({ reservas: [], total: 0 })
    .mockResolvedValueOnce({ huecos: [], total: 0 })
  const api = crearApiReservas(pedir)
  expect(await api.citas(periodo, id)).toEqual([
    { id: "A", clienteId: id },
    { id: "B", clienteId: id },
  ])
  await api.citas(periodo)
  await api.huecos(periodo)
  const consulta = "?desde=2026-12-28&hasta=2027-01-03&limite=100&desplazamiento="
  expect(pedir.mock.calls.map((c) => c[0])).toEqual([
    "/reservas/clientes/" + id + consulta + "0",
    "/reservas/clientes/" + id + consulta + "1",
    "/reservas" + consulta + "0",
    "/disponibilidad/huecos" + consulta + "0",
  ])
})

it("aplica las reglas de los contratos antes de mutar y conserva la clave de la operación", async () => {
  const pedir = jest.fn().mockResolvedValue({})
  const api = crearApiReservas(pedir)
  const op = { operacionId: id, huecoId: id, clienteId: id, servicio: "seguimiento" as const }
  expect(() => api.asignar({ ...op, clienteId: "" })).toThrow()
  expect(() =>
    api.cargar(id, { operacionId: id, servicio: "entrenoPersonal", creditos: 0 }),
  ).toThrow()
  expect(() =>
    api.ajustar(id, { operacionId: id, servicio: "entrenoPersonal", creditos: -1, motivo: "  " }),
  ).toThrow()
  expect(() =>
    api.abrir({
      operacionId: id,
      fecha: "2026-11-31",
      horaInicio: "12:80",
      duracionMinutos: 30,
      semanas: 1,
      servicios: ["seguimiento"],
    }),
  ).toThrow()
  expect(pedir).not.toHaveBeenCalled()
  await api.asignar(op)
  await api.cancelar(id, false)
  await api.asistencia(id, true)
  await api.cerrar(id)
  await api.seguimiento(id, false)
  expect(
    pedir.mock.calls.map(([path, , options]) => [path, options.method, JSON.parse(options.body)]),
  ).toEqual([
    ["/reservas", "POST", op],
    ["/reservas/" + id + "/cancelacion", "PATCH", { devolver: false }],
    ["/reservas/" + id + "/asistencia", "PATCH", { asistio: true }],
    ["/disponibilidad/huecos/" + id + "/cerrar", "PATCH", {}],
    ["/bonos/clientes/" + id + "/seguimiento", "PATCH", { activo: false }],
  ])
})
it("nunca usa el saldo de otra persona ni deja un movimiento de otro titular en pantalla", async () => {
  const pedir = jest
    .fn()
    .mockResolvedValueOnce({ clienteId: "otro" })
    .mockResolvedValueOnce({ movimientos: [{ clienteId: "otro" }], total: 1 })
  const api = crearApiReservas(pedir as PeticionAutenticada)
  await expect(api.saldo(id)).rejects.toThrow()
  await expect(api.movimientos(id)).rejects.toThrow()
})
it("una página sin avance no se presenta como agenda completa", async () => {
  const pedir = jest.fn().mockResolvedValue({ huecos: [], total: 3 })
  await expect(crearApiReservas(pedir).huecos(periodo)).rejects.toThrow()
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("si se cierra la vista durante la consulta no pide otra página de citas", async () => {
  const pendiente = new AbortController()
  const pedir = jest.fn().mockImplementationOnce(async () => {
    pendiente.abort()
    return { reservas: [{ id: "A", clienteId: id }], total: 2 }
  })
  await expect(crearApiReservas(pedir).citas(periodo, id, pendiente.signal)).rejects.toThrow(
    "cancelada",
  )
  expect(pedir).toHaveBeenCalledTimes(1)
  expect(pedir.mock.calls[0]?.[2].signal).toBe(pendiente.signal)
})
