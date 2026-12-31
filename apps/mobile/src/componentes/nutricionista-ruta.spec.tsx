import { fireEvent, render, screen } from "@testing-library/react-native"
import type { ResumenUsuario } from "@alpha-omega/shared"
import Nutricionista from "../../app/nutricionista"
import { asignarCliente, ErrorDelServidor, leerAsignaciones, listarUsuarios } from "../lib/api"
import { useSesion } from "../sesion"

const mockPush = jest.fn()
const mockRouter = { push: mockPush }
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
jest.mock("../lib/api", () => ({
  ...jest.requireActual("../lib/api"),
  listarUsuarios: jest.fn(),
  leerAsignaciones: jest.fn(),
  asignarCliente: jest.fn(),
  retirarCliente: jest.fn(),
}))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const persona = (id: string, nombre: string): ResumenUsuario =>
  ({ id, nombre, apellidos: "", email: `${id}@prueba.local`, estado: "activo" }) as ResumenUsuario
const pagina = (...usuarios: ResumenUsuario[]) =>
  ({ usuarios, total: usuarios.length }) as Awaited<ReturnType<typeof listarUsuarios>>

beforeEach(() => {
  mockPush.mockClear()
  const sesion = {
    estado: { fase: "dentro", tokenAcceso: "token", usuario: { rol: "entrenador" } },
    pedir: jest.fn(),
  } as unknown as ReturnType<typeof useSesion>
  jest.mocked(useSesion).mockReturnValue(sesion)
  jest.mocked(listarUsuarios).mockReset()
  jest.mocked(leerAsignaciones).mockReset()
  jest.mocked(asignarCliente).mockReset()
})

it("sin nutricionista explica qué verá y lleva a crear su perfil", async () => {
  jest.mocked(listarUsuarios).mockResolvedValue(pagina())
  await render(<Nutricionista />)
  await fireEvent.press(await screen.findByRole("button", { name: "Crear su perfil" }))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/cliente/nuevo",
    params: { rol: "nutricionista" },
  })
})

it("mientras carga lo anuncia y después deja repartir clientes", async () => {
  let responder!: () => void
  jest
    .mocked(listarUsuarios)
    .mockImplementationOnce(
      () => new Promise((fin) => (responder = () => fin(pagina(persona("nutri", "Nuria"))))),
    )
    .mockResolvedValue(pagina(persona("ana", "Ana")))
  jest
    .mocked(leerAsignaciones)
    .mockResolvedValue({ clienteIds: [] } as unknown as Awaited<
      ReturnType<typeof leerAsignaciones>
    >)
  await render(<Nutricionista />)
  expect(screen.getByRole("progressbar", { name: "Cargando el reparto" })).toBeOnTheScreen()
  responder()
  const interruptor = await screen.findByLabelText("Ana. El nutricionista no lo ve")
  await fireEvent(interruptor, "valueChange", true)
  expect(asignarCliente).toHaveBeenCalledWith(expect.anything(), "nutri", "ana")
  expect(await screen.findByLabelText("Ana. El nutricionista lo ve")).toBeOnTheScreen()
})

it("si no carga avisa y «Reintentar» vuelve a pedirlo", async () => {
  jest
    .mocked(listarUsuarios)
    .mockRejectedValueOnce(new ErrorDelServidor(503))
    .mockResolvedValue(pagina())
  await render(<Nutricionista />)
  await fireEvent.press(await screen.findByRole("button", { name: "Reintentar" }))
  expect(await screen.findByText("Aún sin nutricionista")).toBeOnTheScreen()
})
