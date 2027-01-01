import { act, render, screen } from "@testing-library/react-native"
import { AvisoDePendientes } from "./aviso-pendientes"
import { habiaPendientes, recordarPendientes } from "./memoria-pendientes"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efecto, [efecto]),
}))
jest.mock("./memoria-pendientes", () => ({
  habiaPendientes: jest.fn(),
  recordarPendientes: jest.fn(),
}))
jest.mock("../componentes/aparicion", () => ({
  Aparicion: ({ children }: { children: React.ReactNode }) => children,
}))

const pedir = jest.fn()
let responder: (cuantos: number) => void
let fallar: (error: Error) => void
const contar = jest.fn(
  () =>
    new Promise<number>((si, no) => {
      responder = si
      fallar = no
    }),
)
const alSaber = jest.fn()
const ver = (oculto = false) =>
  render(
    <AvisoDePendientes
      oculto={oculto}
      alSaber={alSaber}
      pedir={pedir}
      abrir={jest.fn()}
      intento={0}
      contar={contar}
      texto={(n) => `${n} pendientes`}
      icono="leads"
      ruta="/leads"
      pista="Abre"
    />,
  )

it("guarda el sitio si la última vez había algo y recuerda el resultado", async () => {
  jest.mocked(habiaPendientes).mockReturnValue(true)
  await ver()
  expect(screen.toJSON()).not.toBeNull()
  expect(screen.queryByText(/pendientes/)).toBeNull()
  await act(async () => responder(3))
  expect(screen.getByText("3 pendientes")).toBeOnTheScreen()
  expect(recordarPendientes).toHaveBeenLastCalledWith("leads", true)
})

it("sin nada pendiente no ocupa sitio ni antes ni después", async () => {
  jest.mocked(habiaPendientes).mockReturnValue(false)
  await ver()
  expect(screen.toJSON()).toBeNull()
  await act(async () => responder(0))
  expect(screen.toJSON()).toBeNull()
  expect(recordarPendientes).toHaveBeenLastCalledWith("leads", false)
})

it("si falla la lectura, suelta el hueco", async () => {
  jest.mocked(habiaPendientes).mockReturnValue(true)
  await ver()
  await act(async () => fallar(new Error("red")))
  expect(screen.toJSON()).toBeNull()
  expect(alSaber).toHaveBeenLastCalledWith("leads")
})

it("oculto pregunta y avisa de que ya lo sabe, pero no se pinta", async () => {
  jest.mocked(habiaPendientes).mockReturnValue(null)
  alSaber.mockClear()
  await ver(true)
  await act(async () => responder(3))
  expect(alSaber).toHaveBeenCalledWith("leads")
  expect(screen.toJSON()).toBeNull()
})
