import { fireEvent, render, screen } from "@testing-library/react-native"
import { ExploradorSerie } from "./explorador-serie"

const puntos = [
  { fecha: "2025-11-01", valor: 11 },
  { fecha: "2026-03-01", valor: 10.02 },
  { fecha: "2026-03-02", valor: 10.01 },
  { fecha: "2026-03-31", valor: 10 },
]
const vista = (datos = puntos) => (
  <ExploradorSerie puntos={datos} unidad="mm" descripcion="Pliegue" />
)

it("aplica ventanas inclusivas hasta la última toma y calcula el cambio dentro de la ventana", async () => {
  await render(vista())
  expect(screen.getByLabelText(/Pliegue\. Primero: 11 mm.*Cambio: −1 mm/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "30 días" }))
  expect(screen.getByLabelText(/Pliegue\. Primero: 10,01 mm.*Cambio: −0,01 mm/)).toBeOnTheScreen()
  expect(screen.getByLabelText("Dato 2 de 2, 31 mar 2026, 10 mm")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Dato anterior" }))
  expect(screen.getByLabelText("Dato 1 de 2, 2 mar 2026, 10,01 mm")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Dato anterior" })).toBeDisabled()
  await fireEvent.press(screen.getByRole("button", { name: "90 días" }))
  expect(screen.getByLabelText("Dato 3 de 3, 31 mar 2026, 10 mm")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Todo" }))
  expect(screen.getByLabelText("Dato 4 de 4, 31 mar 2026, 10 mm")).toBeOnTheScreen()
})

it("si solo queda una toma explica el límite y permite recuperar la serie", async () => {
  await render(vista([puntos[0]!, puntos[3]!]))
  await fireEvent.press(screen.getByRole("button", { name: "30 días" }))
  expect(screen.queryByRole("image")).toBeNull()
  expect(screen.getByText(/Solo hay una toma/)).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Todo" }))
  expect(screen.getByRole("image")).toBeOnTheScreen()
})

it("permite recorrer dos registros de la misma fecha, incluso con valor cero", async () => {
  await render(vista([{ fecha: "2026-03-31", valor: 0 }, puntos.at(-1)!]))
  await fireEvent.press(screen.getByRole("button", { name: "Dato anterior" }))
  expect(screen.getByLabelText("Dato 1 de 2, 31 mar 2026, 0 mm")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Dato siguiente" }))
  expect(screen.getByLabelText("Dato 2 de 2, 31 mar 2026, 10 mm")).toBeOnTheScreen()
  expect(screen.queryByText("30 días")).toBeNull()
})

it("sitúa el indicador en la toma tocada y permite volver con los botones", async () => {
  await render(vista())
  await fireEvent(screen.getByRole("image"), "layout", {
    nativeEvent: { layout: { width: 330, height: 140 } },
  })
  await fireEvent.press(screen.getByTestId("elegir-punto", { includeHiddenElements: true }), {
    nativeEvent: { locationX: 54, locationY: 8 },
  })
  expect(screen.getByLabelText("Dato 1 de 4, 1 nov 2025, 11 mm")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Dato siguiente" }))
  expect(screen.getByLabelText("Dato 2 de 4, 1 mar 2026, 10,02 mm")).toBeOnTheScreen()
})

it("sigue el arrastre horizontal y no cambia el valor al recorrer la página en vertical", async () => {
  await render(
    vista(Array.from({ length: 10 }, (_, i) => ({ fecha: `2026-03-${10 + i}`, valor: i }))),
  )
  await fireEvent(screen.getByRole("image"), "layout", {
    nativeEvent: { layout: { width: 330, height: 140 } },
  })
  const zona = screen.getByTestId("elegir-punto", { includeHiddenElements: true })
  const tocar = (evento: string, x: number, y: number, dedos = 1) =>
    fireEvent(zona, evento, {
      nativeEvent: { locationX: x, locationY: y, touches: Array(dedos).fill({}) },
    })
  await tocar("touchStart", 301, 30)
  await tocar("touchMove", 271, 120)
  await tocar("touchMove", 60, 121)
  await tocar("touchEnd", 60, 121)
  expect(screen.getByLabelText(/^Dato 10 de 10/)).toBeOnTheScreen()
  await tocar("touchStart", 295, 34)
  await tocar("touchMove", 172, 40)
  expect(screen.getByLabelText(/^Dato 5 de 10/)).toBeOnTheScreen()
  await tocar("touchMove", 56, 80)
  expect(screen.getByLabelText(/^Dato 1 de 10/)).toBeOnTheScreen()
  await tocar("touchMove", 140, 88, 2)
  await tocar("touchMove", 300, 90)
  expect(screen.getByLabelText(/^Dato 1 de 10/)).toBeOnTheScreen()
})
