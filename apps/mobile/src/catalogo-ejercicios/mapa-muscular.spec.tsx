import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { GRUPOS_MUSCULARES } from "@alpha-omega/shared"
import { Catalogo } from "./catalogo"
import { ETIQUETA_DE_GRUPO } from "./grupos"
import { catalogoEnMemoria, ejercicioDePrueba } from "./pruebas/catalogo-en-memoria"
import { SelectorEjercicios } from "../entrenamiento-entrenador/selector-ejercicios"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 18, left: 0 }),
}))

const press = ejercicioDePrueba("3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b01", "Press de banca", "pecho", [
  "triceps",
])
const fondos = ejercicioDePrueba("3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b02", "Fondos", "triceps", [
  "pecho",
])
const retirada = ejercicioDePrueba(
  "3f2b8c1e-4d5a-4f6b-8a9c-0d1e2f3a4b03",
  "Aperturas",
  "pecho",
  [],
  "retirado",
)
const pulsar = async (name: string) => fireEvent.press(await screen.findByRole("button", { name }))
const catalogo = () => catalogoEnMemoria([press, fondos, retirada])

it("permite elegir los once grupos sin tocar el dibujo y aplica solo el músculo principal", async () => {
  const api = catalogo()
  const buscar = jest.spyOn(api, "buscar")
  await render(<Catalogo api={api} onNuevo={jest.fn()} onAbrir={jest.fn()} />)
  await screen.findByRole("button", { name: "Fondos. Tríceps" })
  await pulsar("Abrir mapa muscular")
  expect(screen.getByRole("header", { name: "Mapa muscular" })).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Ver ejercicios" })).toBeDisabled()
  for (const grupo of GRUPOS_MUSCULARES) {
    expect(
      screen.getByRole("button", { name: "Elegir " + ETIQUETA_DE_GRUPO[grupo] }),
    ).toBeOnTheScreen()
  }
  await pulsar("Elegir Pecho")
  expect(screen.getByRole("button", { name: "Elegir Pecho" })).toBeSelected()
  expect(buscar).toHaveBeenCalledTimes(1)
  await pulsar("Ver ejercicios de Pecho")
  await waitFor(() => expect(screen.queryByRole("button", { name: "Fondos. Tríceps" })).toBeNull())
  expect(screen.getByRole("button", { name: "Press de banca. Pecho" })).toBeOnTheScreen()
  expect(screen.queryByText("Aperturas")).toBeNull()
  expect(buscar).toHaveBeenLastCalledWith(
    expect.objectContaining({ grupoPrincipal: "pecho", estado: "publicado" }),
  )
  await pulsar("Incluir secundarios de Pecho")
  await screen.findByRole("button", { name: "Fondos. Tríceps" })
  expect(buscar).toHaveBeenLastCalledWith(expect.objectContaining({ grupo: "pecho" }))
  await pulsar("Solo principal de Pecho")
  await waitFor(() => expect(screen.queryByRole("button", { name: "Fondos. Tríceps" })).toBeNull())
  expect(buscar).toHaveBeenLastCalledWith(expect.objectContaining({ grupoPrincipal: "pecho" }))
})

it("el dibujo y los controles comparten selección y cerrar descarta cambios sin consultar", async () => {
  const api = catalogo()
  const buscar = jest.spyOn(api, "buscar")
  await render(<Catalogo api={api} onNuevo={jest.fn()} onAbrir={jest.fn()} />)
  await screen.findByRole("button", { name: "Press de banca. Pecho" })
  await pulsar("Abrir mapa muscular")
  await fireEvent.press(screen.getByTestId("mapa-dorso-gluteos", { includeHiddenElements: true }))
  expect(screen.getByRole("button", { name: "Elegir Glúteos" })).toBeSelected()
  await pulsar("Cerrar")
  expect(buscar).toHaveBeenCalledTimes(1)
  expect(screen.getByRole("button", { name: "Quitar el filtro de grupo" })).toBeSelected()
})

it("muestra la licencia del dibujo en la propia hoja", async () => {
  await render(<Catalogo api={catalogo()} onNuevo={jest.fn()} onAbrir={jest.fn()} />)
  await pulsar("Abrir mapa muscular")
  await pulsar("Licencia del mapa")
  expect(screen.getByText(/Copyright \(c\) 2022 ELABBASSI Hicham/)).toBeOnTheScreen()
})

it("el selector también limita el grupo y permite volver a todos sin perder lo añadido", async () => {
  const elegir = jest.fn()
  await render(<SelectorEjercicios api={catalogo()} elegir={elegir} alTerminar={jest.fn()} />)
  await pulsar("Añadir Fondos")
  await pulsar("Abrir mapa muscular")
  await pulsar("Elegir Pecho")
  await pulsar("Ver ejercicios de Pecho")
  await waitFor(() => expect(screen.queryByRole("button", { name: "Añadir Fondos" })).toBeNull())
  expect(screen.getByRole("button", { name: "Añadir Press de banca" })).toBeOnTheScreen()
  await pulsar("Quitar el filtro de grupo")
  expect(
    (await screen.findByRole("button", { name: "Añadir Fondos" })).props.accessibilityValue,
  ).toEqual({ text: "Añadido 1" })
  expect(elegir).toHaveBeenCalledTimes(1)
})
