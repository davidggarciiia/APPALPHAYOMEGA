import { renderHook, waitFor } from "@testing-library/react-native"
import { leerUsuario, listarMisClientes } from "../lib/api"
import { useSesion } from "../sesion"
import { useNombreCliente } from "./use-nombre-cliente"

jest.mock("../lib/api", () => ({ leerUsuario: jest.fn(), listarMisClientes: jest.fn() }))
jest.mock("../sesion", () => ({ useSesion: jest.fn() }))

const pedir = jest.fn()
const sesion = (rol: string): void => {
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "p", rol } },
    pedir,
  } as unknown as ReturnType<typeof useSesion>)
}
const cliente = { id: "c", nombre: "Ana", apellidos: "Ruiz" }

beforeEach(() => jest.clearAllMocks())

it("usa el nombre de la ruta sin preguntar", async () => {
  sesion("entrenador")
  const { result } = await renderHook(() => useNombreCliente("c", "Ana Ruiz"))
  expect(result.current).toBe("Ana Ruiz")
  expect(leerUsuario).not.toHaveBeenCalled()
})

it("desde un enlace directo lo lee el entrenador de la ficha", async () => {
  sesion("entrenador")
  jest.mocked(leerUsuario).mockResolvedValue(cliente as never)
  const { result } = await renderHook(() => useNombreCliente("c", undefined))
  await waitFor(() => expect(result.current).toBe("Ana Ruiz"))
})

it("el nutricionista lo lee de sus clientes, no de la ficha", async () => {
  sesion("nutricionista")
  jest.mocked(listarMisClientes).mockResolvedValue({ usuarios: [cliente], total: 1 } as never)
  const { result } = await renderHook(() => useNombreCliente("c", undefined))
  await waitFor(() => expect(result.current).toBe("Ana Ruiz"))
  expect(leerUsuario).not.toHaveBeenCalled()
})

it("si falla la lectura, la ficha sigue con un nombre genérico", async () => {
  sesion("entrenador")
  jest.mocked(leerUsuario).mockRejectedValue(new Error("red"))
  const { result } = await renderHook(() => useNombreCliente("c", ""))
  await waitFor(() => expect(leerUsuario).toHaveBeenCalled())
  expect(result.current).toBe("Cliente")
})
