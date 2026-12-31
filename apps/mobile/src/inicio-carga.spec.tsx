import { fireEvent, render, screen } from "@testing-library/react-native"

import Inicio from "../app/(secciones)/index"
import { useSesion } from "./sesion"
import { useEntrenamiento } from "./entrenamiento/use-entrenamiento"

const mockPush = jest.fn()
jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  return {
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (efecto: () => void | (() => void)) => React.useEffect(efecto, [efecto]),
  }
})
jest.mock("./sesion", () => ({ useSesion: jest.fn() }))
jest.mock("./entrenamiento/use-entrenamiento", () => ({ useEntrenamiento: jest.fn() }))
jest.mock("./seguimiento/use-seguimiento", () => ({ useSeguimiento: () => ({}) }))
jest.mock("./nutricion/api", () => ({ useNutricion: () => ({}) }))
jest.mock("./entrenamiento/semana", () => ({ SemanaEntrenamiento: () => null }))
jest.mock("./nutricion/hoy-inicio", () => ({ HoyInicio: () => null }))
jest.mock("./inicio-entrenador/inicio-entrenador", () => ({ InicioEntrenador: () => null }))

it.each(["comprobando", "fuera", "local"])(
  "muestra una espera accesible mientras Inicio sale de la fase %s, sin cargar datos privados",
  async (fase) => {
    const plan = jest.fn()
    jest
      .mocked(useEntrenamiento)
      .mockReturnValue({ plan } as unknown as ReturnType<typeof useEntrenamiento>)
    jest.mocked(useSesion).mockReturnValue({
      estado: { fase },
      pedir: jest.fn(),
      salir: jest.fn(),
    } as unknown as ReturnType<typeof useSesion>)
    await render(<Inicio />)
    expect(screen.getByLabelText("Abriendo pantalla")).toBeOnTheScreen()
    expect(screen.queryByText("Mi perfil")).toBeNull()
    expect(plan).not.toHaveBeenCalled()
  },
)

it("nutrición abre una dieta asignada sin pasar por la lista completa", async () => {
  const pedir = jest.fn().mockResolvedValue({
    total: 4,
    usuarios: ["Paula", "Marcos", "Esther", "Isaac"].map((nombre, i) => ({
      id: String(i),
      nombre,
      apellidos: "Soler",
      email: `cliente${i}@ejemplo.test`,
      rol: "cliente",
      estado: "activo",
    })),
  })
  jest.mocked(useSesion).mockReturnValue({
    estado: { fase: "dentro", usuario: { id: "nutri", rol: "nutricionista", nombre: "David" } },
    pedir,
    salir: jest.fn(),
  } as unknown as ReturnType<typeof useSesion>)
  await render(<Inicio />)
  await fireEvent.press(await screen.findByText("Paula Soler"))
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/nutricion/cliente/[id]",
    params: { id: "0", nombre: "Paula Soler" },
  })
  expect(screen.queryByText("Isaac Soler")).toBeNull()
  expect(screen.getByText("4 clientes asignados")).toBeOnTheScreen()
  expect(pedir).toHaveBeenCalledTimes(1)
})
