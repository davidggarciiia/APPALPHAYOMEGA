import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AccessibilityInfo } from "react-native"
import { withTiming } from "react-native-reanimated"
import { useMovimientoReducido } from "../componentes/movimiento"
import { ConfirmacionSesion } from "./resultado"

jest.mock("react-native-reanimated", () => {
  const base = jest.requireActual("react-native-reanimated/mock")
  return { ...base, withTiming: jest.fn(base.withTiming) }
})
// El reproductor nativo y los recursos reales se verifican en trazo-logo.spec.tsx.
jest.mock("../componentes/trazo-logo", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  const { View } = jest.requireActual<typeof import("react-native")>("react-native")
  return {
    TrazoLogo: () =>
      React.createElement(View, {
        accessible: true,
        accessibilityLabel: "Alpha & Omega",
        accessibilityRole: "image",
      }),
  }
})

const base = { estado: "enviado" as const, hechas: 12, total: 13, duracion: 4320 }
beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
})
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it("confirma el envío con el resumen y permite salir desde el primer momento", async () => {
  expect(ConfirmacionSesion).toEqual(expect.any(Function))
  const salir = jest.fn()
  await render(<ConfirmacionSesion {...base} salir={salir} />)
  expect(screen.getByRole("header", { name: "ENVIADO" })).toBeTruthy()
  expect(screen.getByRole("text", { name: "12 de 13 series · 1 h 12 min" })).toBeTruthy()
  expect(screen.getByRole("image", { name: "Alpha & Omega" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Listo" })).toBeEnabled()
  await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
  expect(salir).toHaveBeenCalledTimes(1)
})

it("distingue el guardado pendiente de un envío y permite reintentarlo", async () => {
  expect(ConfirmacionSesion).toEqual(expect.any(Function))
  const reintentar = jest.fn()
  const vista = await render(
    <ConfirmacionSesion {...base} estado="guardado" reintentar={reintentar} />,
  )
  expect(screen.getByRole("header", { name: "GUARDADO" })).toBeTruthy()
  expect(screen.getByText("Se enviará cuando tengas conexión.")).toBeTruthy()
  expect(screen.queryByRole("header", { name: "ENVIADO" })).toBeNull()
  expect(screen.queryByRole("image", { name: "Alpha & Omega" })).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Reintentar ahora" }))
  expect(reintentar).toHaveBeenCalledTimes(1)
  await vista.rerender(
    <ConfirmacionSesion {...base} estado="guardado" reintentar={reintentar} ocupado />,
  )
  expect(screen.getByRole("button", { name: "Reintentar ahora" })).toBeDisabled()
})

it("no inventa duración ni muestra revisión en registros antiguos", async () => {
  expect(ConfirmacionSesion).toEqual(expect.any(Function))
  await render(<ConfirmacionSesion {...{ ...base, duracion: null, revisada: true }} />)
  expect(screen.getByRole("text", { name: "12 de 13 series" })).toBeTruthy()
  expect(screen.queryByText(/revisad/i)).toBeNull()
  expect(screen.queryByText(/0 min/)).toBeNull()
})

it("con movimiento reducido presenta todo inmediatamente y no programa interpolaciones", async () => {
  expect(ConfirmacionSesion).toEqual(expect.any(Function))
  await render(<ConfirmacionSesion {...base} salir={() => undefined} />)
  await act(() => jest.advanceTimersByTime(5000))
  expect(withTiming).not.toHaveBeenCalled()
  expect(screen.queryByTestId("confirmacion-cortina", { includeHiddenElements: true })).toBeNull()
  expect(screen.getByRole("button", { name: "Listo" })).toBeEnabled()
  expect(screen.getByRole("text", { name: "12 de 13 series · 1 h 12 min" })).toBeTruthy()
})

const contando = () => screen.queryByTestId("numero-contando", { includeHiddenElements: true })

/** La app ya conoce el ajuste de movimiento cuando se llega a esta pantalla. */
async function conMovimiento(pantalla: React.JSX.Element): Promise<void> {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false)
  function Ajuste({ children }: { children?: React.ReactNode }): React.ReactNode {
    useMovimientoReducido()
    return children
  }
  const vista = await render(<Ajuste />)
  await act(async () => undefined)
  await vista.rerender(<Ajuste>{pantalla}</Ajuste>)
}

it("muestra el título y Listo directamente mientras cuenta las series", async () => {
  const salir = jest.fn()
  await conMovimiento(<ConfirmacionSesion {...base} salir={salir} />)
  expect(screen.queryByTestId("confirmacion-cortina", { includeHiddenElements: true })).toBeNull()
  expect(screen.getByRole("header", { name: "ENVIADO" })).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Listo" })).toBeEnabled()
  expect(screen.getByRole("text", { name: "12 de 13 series · 1 h 12 min" })).toBeTruthy()
  expect(contando()).toHaveTextContent("0")
  await act(() => jest.advanceTimersByTime(1000))
  expect(contando()).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Listo" }))
  expect(salir).toHaveBeenCalledTimes(1)
})

it("nombra la sesión y su fecha", async () => {
  await render(<ConfirmacionSesion {...base} nombre="Empuje A" fecha="Lunes, 21 nov" />)
  expect(screen.getByText("Empuje A · Lunes, 21 nov")).toBeOnTheScreen()
})

it("al abrir una sesión ya enviada muestra el resumen sin repetir la celebración", async () => {
  await conMovimiento(<ConfirmacionSesion {...base} celebrar={false} salir={() => undefined} />)
  expect(screen.getByRole("header", { name: "ENVIADO" })).toBeOnTheScreen()
  expect(screen.queryByRole("image", { name: "Alpha & Omega" })).toBeNull()
  expect(contando()).toBeNull()
  expect(withTiming).not.toHaveBeenCalled()
  expect(screen.getByRole("text", { name: "12 de 13 series · 1 h 12 min" })).toBeTruthy()
  expect(screen.getByRole("button", { name: "Listo" })).toBeEnabled()
})
