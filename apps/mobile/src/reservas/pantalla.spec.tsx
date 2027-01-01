import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { PantallaReservas } from "./pantalla"
import type { ApiReservas } from "./api"
import { ErrorDePermiso, ErrorDeRed } from "../lib/http"
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000022"),
}))
jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
const fecha = "2026-12-29"
const clienteId = "10000000-0000-4000-8000-000000000001"
const cita = {
  id: "cita",
  clienteId,
  entrenadorId: "e",
  estado: "confirmada",
  asistio: null,
  fecha,
  horaInicio: "16:30",
  inicioEn: "2026-12-29T15:30:00Z",
  finEn: "2026-12-29T16:30:00Z",
  duracionMinutos: 60,
  cantidadConsumida: 1,
  servicio: "entrenoPersonal",
}
const libre = {
  ...cita,
  id: "libre",
  estado: "libre",
  servicios: ["entrenoPersonal", "seguimiento"],
}
const saldo = {
  clienteId,
  saldos: [{ servicio: "entrenoPersonal", creditos: 4 }],
  seguimiento: { activo: true, mes: "2026-12", minutosDisponibles: 90 },
}
function datos() {
  return {
    citas: jest.fn().mockResolvedValue([cita]),
    huecos: jest.fn().mockResolvedValue([]),
    clientes: jest
      .fn()
      .mockResolvedValue([
        { id: clienteId, nombre: "Paula", apellidos: "López", rol: "cliente", estado: "activo" },
      ]),
    saldo: jest.fn().mockResolvedValue(saldo),
    movimientos: jest.fn().mockResolvedValue({ movimientos: [], total: 0 }),
  }
}
const ver = async (
  api: ReturnType<typeof datos>,
  entrenador = false,
  id: string | undefined = clienteId,
) =>
  render(
    <PantallaReservas
      api={api as unknown as ApiReservas}
      entrenador={entrenador}
      clienteId={id || undefined}
      fechaInicial={fecha}
      volver={jest.fn()}
    />,
  )
const boton = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }))
it("el cliente consulta solo sus citas y bonos y cambia de semana entre años", async () => {
  const api = datos()
  await ver(api)
  expect(api.citas).toHaveBeenCalledWith({ desde: "2026-12-28", hasta: "2027-01-03" }, clienteId)
  expect(api.saldo).toHaveBeenCalledWith(clienteId)
  expect(api.huecos).not.toHaveBeenCalled()
  expect(api.clientes).not.toHaveBeenCalled()
  expect(screen.getByText("16:30")).toBeTruthy()
  expect(screen.getByText("4 créditos")).toBeTruthy()
  expect(screen.getByText("90 min")).toBeTruthy()
  expect(screen.queryByText(/Abrir hueco|Cancelar cita|Cargar bono/)).toBeNull()
  await boton("Semana siguiente")
  expect(api.citas).toHaveBeenLastCalledWith(
    { desde: "2027-01-04", hasta: "2027-01-10" },
    clienteId,
  )
  expect(screen.queryByText("16:30")).toBeNull()
})
it("el entrenador distingue una cancelación y el hueco disponible sin sumar dos citas", async () => {
  const api = datos()
  api.huecos.mockResolvedValue([libre])
  api.citas.mockResolvedValue([{ ...cita, estado: "cancelada", devuelto: true, huecoId: "libre" }])
  await ver(api, true, "")
  expect(api.saldo).not.toHaveBeenCalled()
  expect(screen.getByText("Paula López")).toBeTruthy()
  expect(screen.getByText("Hueco libre")).toBeTruthy()
  expect(screen.getByText(/Cancelada.*devuelt/)).toBeTruthy()
})
it("descarta respuestas antiguas al cambiar de semana y retira el saldo con permisos revocados", async () => {
  const api = datos()
  let resolver!: (value: unknown) => void
  api.citas
    .mockReturnValueOnce(
      new Promise((r) => {
        resolver = r
      }),
    )
    .mockResolvedValueOnce([])
  await ver(api)
  await boton("Semana siguiente")
  await act(async () => resolver([cita]))
  expect(screen.queryByText("16:30")).toBeNull()
  expect(screen.getByText("4 créditos")).toBeTruthy()
  api.citas.mockRejectedValueOnce(new ErrorDePermiso("denegado"))
  await boton("Actualizar agenda")
  expect(screen.queryByText("4 créditos")).toBeNull()
  expect(screen.getByText(/No tienes permiso/)).toBeTruthy()
})

it("al actualizar conserva la agenda a la vista hasta que llega la nueva", async () => {
  const api = datos()
  await ver(api)
  expect(screen.getByText("4 créditos")).toBeTruthy()
  let resolver: (citas: (typeof cita)[]) => void = () => undefined
  api.citas.mockReturnValueOnce(new Promise((r) => (resolver = r)) as never)
  await boton("Actualizar agenda")
  expect(screen.getByText("4 créditos")).toBeTruthy()
  await act(async () => resolver([cita]))
  expect(screen.getByText("4 créditos")).toBeTruthy()
  expect(screen.getByText("16:30")).toBeTruthy()
})

const escribir = (nombre: string, valor: string) =>
  fireEvent.changeText(screen.getByLabelText(nombre), valor)
const elegir = (nombre: string) => fireEvent.press(screen.getByRole("radio", { name: nombre }))
it("abre huecos semanales tras revisar y conserva la operación al reintentar sin cobertura", async () => {
  const api = {
    ...datos(),
    abrir: jest
      .fn()
      .mockRejectedValueOnce(new ErrorDeRed())
      .mockResolvedValue({ huecos: [libre], total: 2 }),
  }
  await ver(api, true, "")
  await boton("Abrir hueco")
  await escribir("Hora de inicio", "25:10")
  await escribir("Semanas", "2")
  await boton("Revisar horario")
  expect(screen.getByText(/hora válida/)).toBeTruthy()
  await escribir("Hora de inicio", "14:30")
  await boton("Revisar horario")
  expect(api.abrir).not.toHaveBeenCalled()
  await boton("Abrir 2 huecos")
  expect(api.abrir).toHaveBeenCalledWith({
    fecha,
    horaInicio: "14:30",
    semanas: 2,
    duracionMinutos: 60,
    servicios: ["entrenoPersonal"],
    operacionId: expect.any(String),
  })
  await boton("Reintentar operación")
  expect(api.abrir.mock.calls[0]).toEqual(api.abrir.mock.calls[1])
  expect(api.citas).toHaveBeenCalledTimes(2)
})
it("obliga a elegir qué devolver y confirmar antes de cancelar una cita de seguimiento", async () => {
  const api = { ...datos(), cancelar: jest.fn().mockResolvedValue({}) }
  api.citas.mockResolvedValue([
    { ...cita, servicio: "seguimiento", mesCupo: "2026-12", cantidadConsumida: 60 },
  ])
  await ver(api, true)
  await boton(/Gestionar cita/)
  await boton("Cancelar cita")
  expect(screen.getByRole("button", { name: "Confirmar cancelación" })).toBeDisabled()
  await elegir("Devolver 60 min")
  expect(screen.getByText(/La devolución suma minutos al cupo de diciembre de 2026/)).toBeTruthy()
  expect(api.cancelar).not.toHaveBeenCalled()
  await boton("Confirmar cancelación")
  expect(api.cancelar).toHaveBeenCalledWith(cita.id, true)
})
it("elige un cliente de la cartera y confirma el consumo de su crédito", async () => {
  const api = { ...datos(), asignar: jest.fn().mockResolvedValue(cita) }
  api.huecos.mockResolvedValue([libre])
  await ver(api, true, "")
  await boton(/Gestionar hueco/)
  await boton(/Paula López/)
  await elegir("Entreno personal")
  expect(api.saldo).toHaveBeenCalledWith(clienteId)
  expect(api.asignar).not.toHaveBeenCalled()
  await boton("Confirmar cita")
  expect(api.asignar).toHaveBeenCalledWith({
    huecoId: "libre",
    servicio: "entrenoPersonal",
    clienteId,
    operacionId: expect.any(String),
  })
})
it("permite registrar asistencia o corregirla", async () => {
  const api = { ...datos(), asistencia: jest.fn().mockResolvedValue({}) }
  api.citas.mockResolvedValue([
    { ...cita, inicioEn: "2025-12-29T15:30:00Z", finEn: "2025-12-29T16:30:00Z", asistio: true },
  ])
  await ver(api, true)
  await boton(/Gestionar cita/)
  await boton("No asistió")
  expect(api.asistencia).toHaveBeenCalledWith(cita.id, false)
})
it("solo permite cerrar huecos tras confirmar y no altera los bonos", async () => {
  const api = { ...datos(), cerrar: jest.fn().mockResolvedValue({}) }
  api.huecos.mockResolvedValue([libre])
  await ver(api, true, "")
  await boton(/Gestionar hueco/)
  await boton("Cerrar hueco")
  expect(api.cerrar).not.toHaveBeenCalled()
  await boton("Confirmar cierre")
  expect(api.cerrar).toHaveBeenCalledWith(libre.id)
  expect(api.saldo).not.toHaveBeenCalled()
})

it("consulta movimientos del cliente con paginación sin mostrar las herramientas de gestión", async () => {
  const api = datos()
  const movimiento = {
    id: "m1",
    tipo: "carga",
    servicio: "entrenoPersonal",
    cantidad: 5,
    nota: "Bono de prueba",
    creadoEn: "2026-12-01T10:00:00Z",
  }
  api.movimientos
    .mockResolvedValueOnce({ movimientos: [movimiento], total: 2 })
    .mockResolvedValueOnce({
      movimientos: [{ ...movimiento, id: "m2", cantidad: 2, nota: null }],
      total: 2,
    })
  await ver(api)
  await boton("Movimientos")
  expect(screen.getByText("Bono de prueba")).toBeTruthy()
  await boton("Ver más movimientos")
  expect(api.movimientos).toHaveBeenLastCalledWith(clienteId, 1)
  expect(screen.getByText("+2 créditos")).toBeTruthy()
  expect(screen.queryByText("Gestionar saldo")).toBeNull()
})
it("el alta de un bono requiere confirmar el cobro externo y revisar el cambio del saldo", async () => {
  const api = { ...datos(), cargar: jest.fn().mockResolvedValue({}) }
  await ver(api, true)
  await boton("Gestionar saldo")
  await boton("Cargar bono")
  await escribir("Créditos", "6")
  await escribir("Nota (opcional)", "Sesiones de enero")
  expect(screen.getByRole("button", { name: "Revisar carga" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("checkbox", { name: "Cobro recibido fuera de la app" }))
  await boton("Revisar carga")
  expect(api.cargar).not.toHaveBeenCalled()
  expect(screen.getByText("4 → 10 créditos")).toBeTruthy()
  await boton("Confirmar carga")
  expect(api.cargar).toHaveBeenCalledWith(clienteId, {
    servicio: "entrenoPersonal",
    creditos: 6,
    nota: "Sesiones de enero",
    operacionId: expect.any(String),
  })
})
it("no resta más créditos de los disponibles y exige un motivo para ajustar", async () => {
  const api = { ...datos(), ajustar: jest.fn().mockResolvedValue({}) }
  await ver(api, true)
  await boton("Gestionar saldo")
  await boton("Ajustar créditos")
  await elegir("Restar")
  await escribir("Créditos", "5")
  await escribir("Motivo", "Corrección")
  await boton("Revisar ajuste")
  expect(screen.getByText(/saldo negativo/)).toBeTruthy()
  await escribir("Créditos", "1")
  await escribir("Motivo", " ")
  await boton("Revisar ajuste")
  expect(screen.getByText(/Indica el motivo/)).toBeTruthy()
  await escribir("Motivo", "Corrección")
  await boton("Revisar ajuste")
  await boton("Confirmar ajuste")
  expect(api.ajustar).toHaveBeenCalledWith(
    clienteId,
    expect.objectContaining({ creditos: -1, motivo: "Corrección" }),
  )
})
it("el seguimiento se cambia con una confirmación específica", async () => {
  const api = { ...datos(), seguimiento: jest.fn().mockResolvedValue({}) }
  await ver(api, true)
  await boton("Gestionar saldo")
  await boton("Desactivar seguimiento")
  expect(api.seguimiento).not.toHaveBeenCalled()
  await boton("Confirmar desactivación")
  expect(api.seguimiento).toHaveBeenCalledWith(clienteId, false)
})
