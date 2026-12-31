import { render, screen, fireEvent } from "@testing-library/react-native"
import { TextInput } from "react-native"
import { useState } from "react"
import { withTiming, cancelAnimation } from "react-native-reanimated"
import { useMovimientoReducido } from "./movimiento"
import { ContenidoSeccion } from "./contenido-seccion"

jest.mock("./movimiento", () => ({
  ...jest.requireActual("./movimiento"),
  useMovimientoReducido: jest.fn(() => false),
}))
let mockRuta = "/"
jest.mock("expo-router", () => ({ usePathname: () => mockRuta }))
jest.mock("react-native-reanimated", () => {
  const base = jest.requireActual("react-native-reanimated/mock")
  return {
    ...base,
    withTiming: jest.fn(base.withTiming),
    cancelAnimation: jest.fn(base.cancelAnimation),
  }
})
beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useMovimientoReducido).mockReturnValue(false)
  mockRuta = "/"
})

function Formulario() {
  const [texto, setTexto] = useState("")
  return <TextInput value={texto} onChangeText={setTexto} accessibilityLabel="Rutina" />
}
const vista = (indice: number) => (
  <ContenidoSeccion indice={indice} style={{ flex: 1 }}>
    <Formulario />
  </ContenidoSeccion>
)

it("solo cambia al elegir otra pestaña, sin desmontar ni bloquear el contenido", async () => {
  const v = await render(vista(0))
  await fireEvent.changeText(screen.getByLabelText("Rutina"), "Torso A")
  await v.rerender(vista(0))
  expect(withTiming).not.toHaveBeenCalled()
  await v.rerender(vista(2))
  expect(withTiming).toHaveBeenCalledTimes(1)
  expect(withTiming).toHaveBeenCalledWith(0, expect.objectContaining({ duration: 190 }))
  expect(screen.getByDisplayValue("Torso A")).toBeOnTheScreen()
  await v.rerender(vista(1))
  expect(withTiming).toHaveBeenCalledTimes(2)
  expect(screen.getByDisplayValue("Torso A")).toBeOnTheScreen()
})

it("abrir un detalle, profundizar y volver empujan una vez cada uno sin perder lo escrito", async () => {
  const v = await render(vista(1))
  await fireEvent.changeText(screen.getByLabelText("Rutina"), "Torso A")
  mockRuta = "/entrenador/cliente/1"
  await v.rerender(vista(-1))
  expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 240 }))
  await v.rerender(vista(-1))
  expect(withTiming).toHaveBeenCalledTimes(1)
  mockRuta = "/entrenador/cliente/1/sesiones"
  await v.rerender(vista(-1))
  expect(withTiming).toHaveBeenCalledTimes(2)
  mockRuta = "/clientes"
  await v.rerender(vista(1))
  expect(withTiming).toHaveBeenCalledTimes(3)
  expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 200 }))
  expect(screen.getByDisplayValue("Torso A")).toBeOnTheScreen()
})

it("el ajuste de movimiento detiene la entrada y no la reproduce al desactivarse", async () => {
  const v = await render(vista(0))
  await v.rerender(vista(1))
  jest.clearAllMocks()
  jest.mocked(useMovimientoReducido).mockReturnValue(true)
  await v.rerender(vista(1))
  expect(cancelAnimation).toHaveBeenCalled()
  await v.rerender(vista(2))
  jest.mocked(useMovimientoReducido).mockReturnValue(false)
  await v.rerender(vista(2))
  expect(withTiming).not.toHaveBeenCalled()
  expect(screen.getByLabelText("Rutina")).toBeOnTheScreen()
})
