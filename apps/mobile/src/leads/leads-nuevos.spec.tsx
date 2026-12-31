import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { AppState } from "react-native"

import { InicioEntrenador } from "../inicio-entrenador/inicio-entrenador"
import { ErrorDeRed } from "../lib/http"

jest.mock("expo-router", () => ({
  useFocusEffect: (efecto: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import("react")>("react")
    useEffect(efecto, [efecto])
  },
}))

let leads: () => Promise<unknown>
const pedir = jest.fn((ruta: string): Promise<unknown> => {
  if (ruta.startsWith("/leads")) return leads()
  if (ruta.startsWith("/entrenamiento/resumen-semanal"))
    return Promise.resolve({
      semana: new URL(ruta, "http://api.test").searchParams.get("semana"),
      clientes: [],
    })
  return Promise.resolve({ usuarios: [], total: 0 })
})
const abrir = jest.fn()
const nuevos = (nuevo: number) => () =>
  Promise.resolve({
    leads: [],
    hayMas: false,
    recuento: { nuevo, contactado: 0, cliente: 0, descartado: 0 },
  })
const vista = (): React.JSX.Element => (
  <InicioEntrenador nombre="Carlos" pedir={pedir as never} abrir={abrir} />
)

beforeEach(() => {
  AppState.currentState = "active"
})

it("avisa en el Inicio de los leads nuevos y los abre", async () => {
  leads = nuevos(3)
  await render(vista())
  await fireEvent.press(await screen.findByRole("button", { name: "3 leads nuevos" }))
  expect(abrir).toHaveBeenLastCalledWith("/leads")
  await fireEvent.press(screen.getByRole("button", { name: "Leads del formulario" }))
  expect(abrir).toHaveBeenCalledTimes(2)

  leads = nuevos(1)
  await fireEvent.press(
    await screen.findByRole("button", { name: "Actualizar el resumen semanal" }),
  )
  expect(await screen.findByText("1 lead nuevo")).toBeOnTheScreen()
})

it.each([
  ["no hay ninguno nuevo", nuevos(0)],
  ["la petición falla", () => Promise.reject(new ErrorDeRed("sin red"))],
  ["la respuesta no llega", () => new Promise(() => undefined)],
])("el Inicio funciona igual y no reserva sitio si %s", async (_caso, respuesta) => {
  leads = respuesta
  await render(vista())
  expect(await screen.findByText("Aún no tienes clientes activos")).toBeOnTheScreen()
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Actualizar el resumen semanal" })).toBeEnabled(),
  )
  expect(screen.queryByText(/leads? nuevos?/)).toBeNull()
  expect(screen.queryByRole("alert")).toBeNull()
  expect(screen.getByRole("button", { name: "Leads del formulario" })).toBeOnTheScreen()
})
