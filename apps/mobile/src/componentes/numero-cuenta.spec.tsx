import { act, render, screen } from "@testing-library/react-native"
import { AccessibilityInfo, Text } from "react-native"

import { TandaInicial } from "./entradas"
import { useMovimientoReducido } from "./movimiento"
import { NumeroCuenta } from "./numero-cuenta"

const contando = () => screen.queryByTestId("numero-contando", { includeHiddenElements: true })

/** Mantiene suscrito el ajuste, como hace el armazón de la app, para que ya se conozca al montar. */
function Ajuste(): React.JSX.Element {
  return <Text>{useMovimientoReducido() ? "reducido" : "normal"}</Text>
}

async function montar(reducido: boolean): Promise<(valor: number) => Promise<void>> {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reducido)
  const vista = await render(<Ajuste />)
  await act(async () => undefined)
  return (valor) =>
    vista.rerender(
      <>
        <Ajuste />
        <NumeroCuenta valor={valor} desde={84} />
      </>,
    )
}

beforeEach(() => jest.useFakeTimers())
afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

it("cuenta desde el inicio, con los mismos decimales, y acaba en el valor exacto", async () => {
  const pintar = await montar(false)
  await pintar(78.6)
  expect(contando()).toHaveTextContent("84,0")
  // El valor definitivo se puede leer desde el primer momento.
  expect(screen.getByText("78,6")).toBeOnTheScreen()
  await act(() => jest.advanceTimersByTime(100))
  const intermedio = Number(String(contando()?.props.children).replace(",", "."))
  expect(intermedio).toBeLessThan(84)
  expect(intermedio).toBeGreaterThan(78.6)
  await act(() => jest.advanceTimersByTime(1000))
  expect(contando()).toBeNull()
  expect(screen.getByText("78,6")).toBeOnTheScreen()
})

it("un cambio a mitad de la cuenta termina en el último valor", async () => {
  const pintar = await montar(false)
  await pintar(78.6)
  await act(() => jest.advanceTimersByTime(100))
  await pintar(80)
  await act(() => jest.advanceTimersByTime(1000))
  expect(contando()).toBeNull()
  expect(screen.getByText("80")).toBeOnTheScreen()
})

it("con movimiento reducido aparece directamente", async () => {
  const pintar = await montar(true)
  await pintar(78.6)
  expect(contando()).toBeNull()
  expect(screen.getByText("78,6")).toBeOnTheScreen()
})

it("lo que se monta cuando la tanda ya ha entrado aparece quieto", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false)
  const lista = (segundo: boolean): React.JSX.Element => (
    <>
      <Ajuste />
      <TandaInicial>
        <NumeroCuenta valor={10} />
        {segundo && <NumeroCuenta valor={20} />}
      </TandaInicial>
    </>
  )
  const vista = await render(<Ajuste />)
  await act(async () => undefined)
  await vista.rerender(lista(false))
  expect(contando()).toHaveTextContent("0")
  await act(() => jest.advanceTimersByTime(1000))
  await vista.rerender(lista(true))
  expect(contando()).toBeNull()
  expect(screen.getByText("20")).toBeOnTheScreen()
})
