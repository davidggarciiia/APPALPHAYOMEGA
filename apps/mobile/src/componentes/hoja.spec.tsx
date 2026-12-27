import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { Platform, Text, TextInput } from "react-native"

import { Hoja } from "./hoja"
import { useMovimientoReducido } from "./movimiento"

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 18, left: 0 }),
}))
jest.mock("./iconos", () => ({ Icono: () => null }))
jest.mock("react-native/Libraries/Components/Keyboard/KeyboardAvoidingView", () => ({
  __esModule: true,
  default: jest.requireActual("react-native").View,
}))
jest.mock("./movimiento", () => ({
  ...jest.requireActual("./movimiento"),
  useMovimientoReducido: jest.fn(() => false),
}))

it("da nombre al diálogo web tanto si tiene título como si no", async () => {
  const plataforma = Object.getOwnPropertyDescriptor(Platform, "OS")!
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" })
  try {
    await render(
      <Hoja visible alCerrar={jest.fn()} titulo="Accesos rápidos" areaLectura="Secciones">
        <Text>Ficha</Text>
      </Hoja>,
    )
    expect(screen.getByTestId("hoja-modal")).toHaveProp("aria-label", "Accesos rápidos")
    expect(screen.getByTestId("hoja-scroll")).toHaveProp("tabIndex", 0)
    expect(screen.getByTestId("hoja-scroll")).toHaveProp("aria-label", "Secciones")
    await screen.rerender(
      <Hoja visible alCerrar={jest.fn()}>
        <Text>Ficha</Text>
      </Hoja>,
    )
    expect(screen.getByTestId("hoja-modal")).toHaveProp("aria-label", "Opciones")
    expect(screen.getByTestId("hoja-scroll").props.tabIndex).toBeUndefined()
  } finally {
    Object.defineProperty(Platform, "OS", plataforma)
  }
})

it("la hoja conserva su contenido y cierra desde botón, fondo o Android", async () => {
  const cerrar = jest.fn()
  await render(
    <Hoja visible alCerrar={cerrar} titulo="Editar ejercicio">
      <Text>Series</Text>
    </Hoja>,
  )
  const modal = screen.getByTestId("hoja-modal")
  expect(modal.props.transparent).toBe(true)
  expect(modal.props.animationType).toBe("none")
  expect(screen.getByText("Series")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar hoja" }))
  await fireEvent(modal, "requestClose")
  expect(cerrar).toHaveBeenCalledTimes(3)
  expect(screen.getByTestId("hoja-contenido")).toHaveStyle({ paddingBottom: 46 })
})

it("reabrir durante la salida cancela el cierre pendiente", async () => {
  jest.useFakeTimers()
  const cerrar = jest.fn()
  await render(
    <Hoja visible alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await screen.rerender(
    <Hoja visible={false} alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await act(() => jest.advanceTimersByTime(100))
  await screen.rerender(
    <Hoja visible alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await act(() => jest.advanceTimersByTime(300))
  expect(screen.getByText("Contenido")).toBeOnTheScreen()
  expect(cerrar).not.toHaveBeenCalled()
  jest.useRealTimers()
})

it("desactiva los controles y los retira del lector al empezar el cierre", async () => {
  jest.useFakeTimers()
  jest.mocked(useMovimientoReducido).mockReturnValue(false)
  const contenido = <TextInput accessibilityLabel="Respuesta" />
  await render(
    <Hoja visible alCerrar={jest.fn()}>
      {contenido}
    </Hoja>,
  )
  expect(screen.getByLabelText("Respuesta")).toBeOnTheScreen()
  await screen.rerender(
    <Hoja visible={false} alCerrar={jest.fn()}>
      {null}
    </Hoja>,
  )
  expect(screen.queryByLabelText("Respuesta")).toBeNull()
  expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull()
  expect(
    screen.getByTestId("hoja-esquiva-teclado", { includeHiddenElements: true }).props.pointerEvents,
  ).toBe("none")
  expect(screen.getByLabelText("Respuesta", { includeHiddenElements: true })).toBeOnTheScreen()
  await act(() => jest.advanceTimersByTime(200))
  expect(screen.queryByLabelText("Respuesta", { includeHiddenElements: true })).toBeNull()
  jest.useRealTimers()
})

it("ignora otro Atrás de Android mientras termina de cerrarse", async () => {
  const cerrar = jest.fn()
  const vista = await render(
    <Hoja visible alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await fireEvent(screen.getByTestId("hoja-modal"), "requestClose")
  expect(cerrar).toHaveBeenCalledTimes(1)
  await vista.rerender(
    <Hoja visible={false} alCerrar={cerrar}>
      {null}
    </Hoja>,
  )
  await fireEvent(screen.getByTestId("hoja-modal"), "requestClose")
  expect(cerrar).toHaveBeenCalledTimes(1)
})

it("al activar reducir movimiento durante la salida se cierra sin esperar", async () => {
  jest.useFakeTimers()
  const cerrar = jest.fn()
  await render(
    <Hoja visible alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await screen.rerender(
    <Hoja visible={false} alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  jest.mocked(useMovimientoReducido).mockReturnValue(true)
  await screen.rerender(
    <Hoja visible={false} alCerrar={cerrar}>
      <Text>Contenido</Text>
    </Hoja>,
  )
  await act(() => jest.advanceTimersByTime(0))
  expect(screen.queryByText("Contenido")).toBeNull()
  jest.useRealTimers()
})

it("mantiene los campos en un scroll que esquiva el teclado con cierre fijo", async () => {
  await render(
    <Hoja visible alCerrar={jest.fn()} titulo="Editar ejercicio">
      <TextInput accessibilityLabel="Series" />
    </Hoja>,
  )
  expect(screen.getByTestId("hoja-esquiva-teclado").props.behavior).toMatch(/padding|height/)
  expect(screen.getByTestId("hoja-scroll").props.keyboardShouldPersistTaps).toBe("handled")
  expect(screen.getByLabelText("Series")).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: "Cerrar" })).toBeOnTheScreen()
})

it("conserva la altura del contenido durante la salida aunque el padre quite la selección", async () => {
  jest.useFakeTimers()
  jest.mocked(useMovimientoReducido).mockReturnValue(false)
  const cerrar = jest.fn()
  await render(
    <Hoja visible alCerrar={cerrar}>
      <Text>Días de la sesión</Text>
    </Hoja>,
  )
  await screen.rerender(
    <Hoja visible={false} alCerrar={cerrar}>
      {null}
    </Hoja>,
  )
  await act(() => jest.advanceTimersByTime(100))
  expect(screen.getByText("Días de la sesión", { includeHiddenElements: true })).toBeOnTheScreen()
  await act(() => jest.advanceTimersByTime(100))
  expect(screen.queryByText("Días de la sesión")).toBeNull()
  await screen.rerender(
    <Hoja visible alCerrar={cerrar}>
      <Text>Otra sesión</Text>
    </Hoja>,
  )
  expect(screen.getByText("Otra sesión")).toBeOnTheScreen()
  expect(screen.queryByText("Días de la sesión")).toBeNull()
  jest.useRealTimers()
})

it("permite una lista virtualizada independiente sin anidar el desplazamiento vertical", async () => {
  await render(
    <Hoja visible alCerrar={jest.fn()} titulo="Biblioteca" listaPropia>
      <Text>Lista con paginación</Text>
    </Hoja>,
  )
  expect(screen.getByText("Lista con paginación")).toBeOnTheScreen()
  expect(screen.queryByTestId("hoja-scroll")).toBeNull()
  await screen.rerender(
    <Hoja visible alCerrar={jest.fn()}>
      <Text>Lectura</Text>
    </Hoja>,
  )
  expect(screen.getByTestId("hoja-scroll")).toBeOnTheScreen()
})

it("no cambia la cabecera durante la salida aunque no tenga cuerpo", async () => {
  jest.useFakeTimers()
  jest.mocked(useMovimientoReducido).mockReturnValue(false)
  try {
    const vista = await render(
      <Hoja visible titulo="Enero" accionCabecera={<Text>Hoy</Text>} alCerrar={jest.fn()}>
        {null}
      </Hoja>,
    )
    await vista.rerender(
      <Hoja visible={false} titulo="Diciembre" alCerrar={jest.fn()}>
        {null}
      </Hoja>,
    )
    const oculto = { includeHiddenElements: true }
    expect(screen.getByText("Enero", oculto)).toBeOnTheScreen()
    expect(screen.getByText("Hoy", oculto)).toBeOnTheScreen()
    expect(screen.queryByText("Diciembre", oculto)).toBeNull()
    await act(() => jest.advanceTimersByTime(205))
    expect(screen.queryByText("Enero", oculto)).toBeNull()
    await vista.unmount()
  } finally {
    jest.useRealTimers()
  }
})
