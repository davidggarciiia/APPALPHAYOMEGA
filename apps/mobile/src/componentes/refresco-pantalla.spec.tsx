import { act, render, screen } from "@testing-library/react-native"
import { RefreshControl, Text, type RefreshControlProps } from "react-native"

import { PantallaDeFormulario } from "./formulario"
import { useRefrescoDePantalla } from "./refresco-pantalla"

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual<typeof import("react-native")>("react-native").View,
}))
jest.mock("./iconos", () => ({ Icono: () => null }))

function Tarjeta({ refrescar }: { refrescar: () => unknown }) {
  useRefrescoDePantalla(refrescar)
  return <Text>Tarjeta</Text>
}
// El doble oficial nativo expone la última instancia, sin reenviar props a su vista.
const doble = RefreshControl as typeof RefreshControl & {
  latestRef: { props: RefreshControlProps } | null
}
const control = () => doble.latestRef!
beforeEach(() => {
  doble.latestRef = null
})

it("repite a la vez todas las tarjetas y espera a la última antes de parar", async () => {
  let terminar = (): void => undefined
  const lenta = jest.fn(() => new Promise<void>((resolver) => (terminar = resolver)))
  const fallida = jest.fn(() => Promise.reject(new Error("sin red")))
  const instantanea = jest.fn()
  await render(
    <PantallaDeFormulario refrescable>
      <Tarjeta refrescar={lenta} />
      <Tarjeta refrescar={fallida} />
      <Tarjeta refrescar={instantanea} />
    </PantallaDeFormulario>,
  )
  expect(control().props.refreshing).toBe(false)
  await act(async () => control().props.onRefresh?.())
  for (const accion of [lenta, fallida, instantanea]) expect(accion).toHaveBeenCalledTimes(1)
  expect(control().props.refreshing).toBe(true)
  await act(async () => control().props.onRefresh?.())
  expect(lenta).toHaveBeenCalledTimes(1)
  await act(async () => terminar())
  expect(control().props.refreshing).toBe(false)
})

it("una respuesta que no llega no deja el indicador girando", async () => {
  jest.useFakeTimers()
  try {
    await render(
      <PantallaDeFormulario refrescable>
        <Tarjeta refrescar={() => new Promise(() => undefined)} />
      </PantallaDeFormulario>,
    )
    await act(async () => control().props.onRefresh?.())
    expect(control().props.refreshing).toBe(true)
    await act(async () => jest.advanceTimersByTimeAsync(10_000))
    expect(control().props.refreshing).toBe(false)
  } finally {
    jest.useRealTimers()
  }
})

it("sin pedirlo, la pantalla no ofrece refresco y la tarjeta no falla", async () => {
  await render(
    <PantallaDeFormulario>
      <Tarjeta refrescar={jest.fn()} />
    </PantallaDeFormulario>,
  )
  expect(screen.getByText("Tarjeta")).toBeOnTheScreen()
  expect(doble.latestRef).toBeNull()
})
