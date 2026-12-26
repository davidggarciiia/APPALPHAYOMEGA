import { render, screen } from "@testing-library/react-native"
import Reservas from "../../app/reservas"
import { useSesion } from "../sesion"

const yo = "00000000-0000-4000-8000-000000000022"
const otra = "00000000-0000-4000-8000-000000000033"
const mockRouter = { push: jest.fn(), replace: jest.fn() }
let mockParams: Record<string, string>
const mockAgenda = jest.fn()
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))
jest.mock("./pantalla", () => ({
  PantallaReservas: (props: unknown) => {
    mockAgenda(props)
    return null
  },
}))
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual("react-native").View,
}))
jest.mock("../componentes/iconos", () => ({ Icono: () => null }))
function sesion(rol: string, fase = "dentro") {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase, usuario: { id: yo, rol } },
    pedir: jest.fn(),
  } as unknown as ReturnType<typeof useSesion>)
}
beforeEach(() => {
  mockAgenda.mockClear()
  mockParams = { clienteId: otra, nombre: "Falso", fecha: "2026-02-31", reservaId: "x" }
})
it("descarta identidad suministrada al cliente, fecha imposible e identificador de reserva inválido", async () => {
  sesion("cliente")
  await render(<Reservas />)
  expect(mockAgenda).toHaveBeenLastCalledWith(
    expect.objectContaining({
      clienteId: yo,
      entrenador: false,
      fechaInicial: undefined,
      reservaId: undefined,
    }),
  )
})
it.each([
  ["nutricionista", "dentro"],
  ["empleado", "dentro"],
  ["cliente", "fuera"],
  ["cliente", "local"],
])("deniega la consulta a %s en fase %s", async (rol, fase) => {
  sesion(rol!, fase!)
  await render(<Reservas />)
  expect(mockAgenda).not.toHaveBeenCalled()
  expect(screen.getByText(/no está disponible/)).toBeTruthy()
})
it("el entrenador puede ir a agenda completa o cliente concreto sin aceptar nombres del enlace", async () => {
  sesion("entrenador")
  const vista = await render(<Reservas />)
  expect(mockAgenda).toHaveBeenLastCalledWith(
    expect.objectContaining({ clienteId: otra, entrenador: true }),
  )
  expect(mockAgenda.mock.calls[0]![0]).not.toHaveProperty("nombre")
  mockParams = {}
  await vista.rerender(<Reservas />)
  expect(mockAgenda).toHaveBeenLastCalledWith(
    expect.objectContaining({ clienteId: undefined, entrenador: true }),
  )
})
