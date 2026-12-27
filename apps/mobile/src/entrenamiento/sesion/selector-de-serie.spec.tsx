import type { EjercicioPrescrito } from "@alpha-omega/shared"
import type { ComponentProps } from "react"
import { SafeAreaInsetsContext } from "react-native-safe-area-context"
import { Dimensions } from "react-native"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { desdePrescripcion } from "../registro-modelo"
import { SelectorDeSerie } from "./selector-de-serie"

function Selector(props: ComponentProps<typeof SelectorDeSerie>) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 22, right: 0, left: 0 }}>
      <SelectorDeSerie {...props} />
    </SafeAreaInsetsContext.Provider>
  )
}
const ventana = Dimensions.get("window")
afterEach(() => {
  Dimensions.set({ window: ventana })
})

function preparar(n: number) {
  const ejercicio: EjercicioPrescrito = {
    id: "movimiento",
    ejercicioId: "sentadilla",
    nombre: "Sentadilla frontal",
    indicaciones: null,
    series: Array.from({ length: n }, (_, i) => ({
      id: "s" + (i + 1),
      tipoMedicion: "repeticiones",
      pesoKg: 27.5,
      repeticiones: 12 + (i % 3),
    })),
  }
  const { series } = desdePrescripcion({ nombre: "Rutina", ejercicios: [ejercicio] })
  Object.assign(series[1]!, { hecha: true, rir: 0 })
  Object.assign(series[2]!, { omitida: true })
  const registros = new Map(series.map((f) => [f.serieId, f]))
  return { ejercicio, registros, actual: "s1", seleccionar: jest.fn() }
}

it.each([
  [320, 675, 1, 5],
  [390, 844, 1, 6],
  [640, 360, 1, 4],
  [320, 675, 2, 4],
  [1440, 900, 1, 11],
])(
  "usa una sola fila con %i × %i a escala %s hasta %i series",
  async (width, height, fontScale, limite) => {
    Dimensions.set({ window: { ...ventana, width, height, fontScale } })
    const datos = preparar(limite)
    await render(<Selector {...datos} />)
    expect(screen.getAllByRole("button")).toHaveLength(limite)
    await fireEvent.press(screen.getByRole("button", { name: /^Serie 2, registrada/ }))
    expect(datos.seleccionar).toHaveBeenCalledWith("s2")
    await screen.rerender(<Selector {...preparar(limite + 1)} />)
    expect(screen.getByRole("button", { name: "Serie siguiente" })).toBeEnabled()
  },
)

it("el selector da acceso a las 30 posiciones, distingue RIR cero, completas y omitidas", async () => {
  Dimensions.set({ window: { ...ventana, width: 320, height: 675, fontScale: 1 } })
  const datos = preparar(30)
  await render(<Selector {...datos} />)
  expect(screen.getByRole("button", { name: "Serie anterior" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("button", { name: "Serie siguiente" }))
  expect(datos.seleccionar).toHaveBeenLastCalledWith("s2")
  await fireEvent.press(screen.getByRole("button", { name: /^Serie 1 de 30/ }))
  expect(await screen.findByRole("button", { name: /^Serie 2, registrada.*RIR 0/ })).toBeEnabled()
  expect(screen.getByRole("button", { name: /^Serie 3, omitida/ })).toBeEnabled()
  await fireEvent.press(screen.getByRole("button", { name: /^Serie 30, pendiente/ }))
  expect(datos.seleccionar).toHaveBeenLastCalledWith("s30")
  await screen.rerender(<Selector {...datos} actual="s30" />)
  expect(await screen.findByRole("button", { name: "Serie siguiente" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("button", { name: "Serie anterior" }))
  expect(datos.seleccionar).toHaveBeenLastCalledWith("s29")
  expect(datos.seleccionar).toHaveBeenCalledTimes(3)
  expect(datos.registros.get("s2")?.rir).toBe(0)
})

it("cerrar sin elegir no altera la serie", async () => {
  const datos = preparar(30)
  await render(<Selector {...datos} actual="s15" />)
  await fireEvent.press(screen.getByRole("button", { name: /^Serie 15 de 30/ }))
  await fireEvent.press(await screen.findByRole("button", { name: "Cerrar" }))
  expect(await screen.findByRole("button", { name: /^Serie 15 de 30/ })).toBeEnabled()
  expect(datos.seleccionar).not.toHaveBeenCalled()
})
