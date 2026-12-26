import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { Text, TextInput } from "react-native"
import * as SecureStore from "expo-secure-store"
import { Apariencia, CambiarApariencia } from "./apariencia"
import { claro, oscuro, crearEstilos, marca } from "../tema"

jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }))

const useEstilos = crearEstilos(({ tema }) => ({ color: tema.texto }))
function Muestra() {
  const estilo = useEstilos()
  return (
    <>
      <Text style={estilo}>Texto</Text>
      <TextInput accessibilityLabel="Edición" />
      <CambiarApariencia />
    </>
  )
}

it("cambia la paleta sin perder el borrador y recupera la elección al abrir", async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(null).mockResolvedValueOnce("claro")
  const arbol = (
    <Apariencia>
      <Muestra />
    </Apariencia>
  )
  const vista = await render(arbol)
  expect(screen.getByText("Texto")).toHaveStyle({ color: oscuro.tema.texto })
  await fireEvent.changeText(screen.getByLabelText("Edición"), "Mi sesión")
  await fireEvent.press(screen.getByLabelText("Usar modo claro"))
  expect(screen.getByText("Texto")).toHaveStyle({ color: claro.tema.texto })
  expect(screen.getByDisplayValue("Mi sesión")).toBeOnTheScreen()
  await waitFor(() =>
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("alphaomega.apariencia", "claro"),
  )
  await vista.unmount()
  await render(arbol)
  expect(await screen.findByLabelText("Usar modo oscuro")).toBeOnTheScreen()
})

function luminancia(hex: string) {
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5)
}
it.each([oscuro, claro])("contraste de texto, acciones y estados (claro=$claro)", ({ tema: t }) => {
  const comprobar = (a: string, b: string) => {
    const x = luminancia(a),
      y = luminancia(b)
    expect((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toBeGreaterThanOrEqual(4.5)
  }
  for (const fondo of [t.fondo, t.superficie, t.superficieAlta]) {
    for (const texto of [
      t.texto,
      t.textoSecundario,
      t.textoTenue,
      t.acento,
      t.error,
      t.exito,
      t.marcador,
    ])
      comprobar(texto, fondo)
  }
  for (const fondo of [t.boton, marca.sombra, marca.luz, marca.reflejo])
    comprobar(t.sobreAcento, fondo)
  comprobar(t.sobreExito, t.exito)
})
