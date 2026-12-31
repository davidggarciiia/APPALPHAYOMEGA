import { act, fireEvent, render, screen } from "@testing-library/react-native"

import { CronometroDeSerie } from "./cronometro-serie"

jest.mock("../../componentes/iconos", () => ({ Icono: () => null }))

const anotar = jest.fn()
const alEmpezar = jest.fn()
const pintar = (bloqueado = false) =>
  render(
    <CronometroDeSerie
      segundos={30}
      contexto="Plancha, serie 1"
      bloqueado={bloqueado}
      empezar={alEmpezar}
      anotar={anotar}
    />,
  )
const empezar = () =>
  fireEvent.press(
    screen.getByRole("button", { name: "Cronometrar 30 segundos — Plancha, serie 1" }),
  )
const pasar = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms))
beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

it("deja cinco segundos para colocarse, cuenta y anota el tiempo una sola vez", async () => {
  await pintar()
  await empezar()
  expect(alEmpezar).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText("Empieza en 5 segundos")).toBeOnTheScreen()
  await pasar(5000)
  expect(screen.getByLabelText("Quedan 30 segundos")).toBeOnTheScreen()
  await pasar(29_000)
  expect(screen.getByLabelText("Queda 1 segundo")).toBeOnTheScreen()
  expect(anotar).not.toHaveBeenCalled()
  await pasar(1000)
  expect(anotar).toHaveBeenCalledTimes(1)
  expect(anotar).toHaveBeenCalledWith(30)
  await pasar(60_000)
  expect(anotar).toHaveBeenCalledTimes(1)
  expect(screen.getByRole("button", { name: /Cronometrar 30/ })).toBeOnTheScreen()
})

it("pararlo antes anota lo hecho; cancelar la preparación no anota nada", async () => {
  await pintar()
  await empezar()
  await pasar(2000)
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar el cronómetro" }))
  expect(anotar).not.toHaveBeenCalled()
  await empezar()
  await pasar(5000 + 18_400)
  await fireEvent.press(screen.getByRole("button", { name: "Parar y anotar el tiempo" }))
  expect(anotar).toHaveBeenCalledTimes(1)
  expect(anotar).toHaveBeenCalledWith(18)
})

it("con la sesión bloqueada no arranca", async () => {
  await pintar(true)
  expect(screen.getByRole("button", { name: /Cronometrar/ })).toBeDisabled()
})
