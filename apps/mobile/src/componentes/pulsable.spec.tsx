import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { AccessibilityInfo, Platform, StyleSheet, Text } from "react-native"
import { cancelAnimation, withSpring } from "react-native-reanimated"

import { tema } from "../tema"
import { ENTRADA, SALIDA } from "./movimiento"
import { Pulsable, estadoWeb } from "./pulsable"

jest.mock("react-native-reanimated", () => {
  const React = jest.requireActual<typeof import("react")>("react")
  const base = jest.requireActual("react-native-reanimated/mock")
  return {
    ...base,
    useSharedValue: (valor: number) => React.useState(() => ({ value: valor }))[0],
    useAnimatedStyle: (calcular: () => object) => calcular,
    withSpring: jest.fn((valor: number) => valor),
    cancelAnimation: jest.fn(),
  }
})

let reducir: (valor: boolean) => void
beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false)
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_evento, oyente) => {
    reducir = oyente as unknown as (valor: boolean) => void
    return { remove: jest.fn() } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>
  })
})
afterEach(() => jest.restoreAllMocks())

const estiloAnimado = (id: string): object => {
  const estilos = screen.getByTestId(id, { includeHiddenElements: true }).props.style as Array<
    object | (() => object)
  >
  return estilos.find((estilo): estilo is () => object => typeof estilo === "function")!()
}

it("conserva nombre, estado, estilo y área táctil, y devuelve la acción al pulsar", async () => {
  const onPress = jest.fn()
  await render(
    <Pulsable
      testID="fila"
      accessibilityLabel="Abrir sesión"
      accessibilityState={{ selected: true }}
      onPress={onPress}
      style={{ padding: 16 }}
    >
      <Text>Empuje</Text>
    </Pulsable>,
  )
  const fila = screen.getByRole("button", { name: "Abrir sesión", selected: true })
  expect(fila).not.toHaveProp("aria-pressed")
  expect(fila).toHaveStyle({ minHeight: 44, minWidth: 44, padding: 16 })
  await fireEvent.press(fila)
  expect(onPress).toHaveBeenCalledTimes(1)
})

it("se contrae al pulsar y recupera la escala con los muelles de marca", async () => {
  await render(
    <Pulsable testID="fila" accessibilityLabel="Abrir" onPress={jest.fn()}>
      <Text>Sesión</Text>
    </Pulsable>,
  )
  await fireEvent(screen.getByRole("button", { name: "Abrir" }), "pressIn", {})
  expect(withSpring).toHaveBeenCalledWith(1, ENTRADA)
  expect(estiloAnimado("fila")).toEqual({ transform: [{ scale: 0.985 }] })
  expect(screen.getByTestId("pulsable-borde", { includeHiddenElements: true })).toHaveStyle({
    borderColor: tema.acento,
  })
  await fireEvent(screen.getByRole("button", { name: "Abrir" }), "pressOut", {})
  expect(withSpring).toHaveBeenCalledWith(0, SALIDA)
  expect(estiloAnimado("fila")).toEqual({ transform: [{ scale: 1 }] })
})

it("con movimiento reducido solo cambia el borde y respeta deshabilitado", async () => {
  const onPress = jest.fn()
  await render(
    <Pulsable testID="fila" accessibilityLabel="Abrir" onPress={onPress}>
      <Text>Sesión</Text>
    </Pulsable>,
  )
  await fireEvent(screen.getByRole("button", { name: "Abrir" }), "pressIn", {})
  await act(() => reducir(true))
  jest.mocked(withSpring).mockClear()
  expect(estiloAnimado("fila")).toEqual({ transform: [{ scale: 1 }] })
  expect(estiloAnimado("pulsable-borde")).toEqual({ opacity: 1 })
  await fireEvent(screen.getByRole("button", { name: "Abrir" }), "pressOut", {})
  expect(withSpring).not.toHaveBeenCalled()
  expect(cancelAnimation).toHaveBeenCalled()
  await screen.rerender(
    <Pulsable testID="fila" accessibilityLabel="Abrir" onPress={onPress} disabled>
      <Text>Sesión</Text>
    </Pulsable>,
  )
  await fireEvent.press(screen.getByRole("button", { name: "Abrir" }))
  expect(onPress).not.toHaveBeenCalled()
  expect(screen.getByRole("button", { name: "Abrir" })).toBeDisabled()
})

it.each([true, false])(
  "en web expone la selección %s de los botones con estado",
  async (selected) => {
    jest.replaceProperty(Platform, "OS", "web")
    await render(
      <Pulsable testID="fila" accessibilityState={{ selected }}>
        <Text>Martes</Text>
      </Pulsable>,
    )
    expect(screen.getByTestId("fila")).toHaveProp("aria-pressed", selected)
    expect(screen.getByTestId("fila").props.accessibilityState.selected).toBe(selected)
  },
)

it.each(["radio", "tab", "menuitem", "checkbox", "link"] as const)(
  "en web un %s mantiene su propio rol sin aria-pressed",
  async (rol) => {
    jest.replaceProperty(Platform, "OS", "web")
    await render(
      <Pulsable testID="fila" accessibilityRole={rol} accessibilityState={{ selected: true }}>
        <Text>Opción</Text>
      </Pulsable>,
    )
    expect(screen.getByTestId("fila")).not.toHaveProp("aria-pressed")
  },
)

it("en web respeta role cuando prevalece sobre accessibilityRole y omite la selección no definida", async () => {
  jest.replaceProperty(Platform, "OS", "web")
  await render(
    <Pulsable testID="fila" role="radio" accessibilityState={{ selected: true }}>
      <Text>Opción</Text>
    </Pulsable>,
  )
  expect(screen.getByTestId("fila")).not.toHaveProp("aria-pressed")
  await screen.rerender(
    <Pulsable testID="fila" accessibilityRole="button">
      <Text>Acción</Text>
    </Pulsable>,
  )
  expect(screen.getByTestId("fila")).not.toHaveProp("aria-pressed")
})

it("en web pulsa sin montar una vista animada por borde y al reducir movimiento solo conserva el contorno", async () => {
  jest.replaceProperty(Platform, "OS", "web")
  await render(
    <Pulsable testID="fila" testOnly_pressed style={{ borderRadius: 8 }}>
      <Text>Ver marca</Text>
    </Pulsable>,
  )
  const fila = screen.getByTestId("fila")
  expect(screen.queryByTestId("pulsable-borde", { includeHiddenElements: true })).toBeNull()
  expect(StyleSheet.flatten(fila.props.style)).toMatchObject({
    transform: [{ scale: 0.985 }],
    borderRadius: 8,
    transitionProperty: "transform, box-shadow",
  })
  await act(() => reducir(true))
  expect(StyleSheet.flatten(fila.props.style)).toMatchObject({
    transform: [{ scale: 1 }],
    boxShadow: expect.stringContaining(tema.acento),
    transitionProperty: "none",
  })
})
it("una tarjeta web deshabilitada sigue sin interacción incluso si se desactiva durante la pulsación", async () => {
  jest.replaceProperty(Platform, "OS", "web")
  const pulsar = jest.fn()
  await render(
    <Pulsable
      testID="fila"
      testOnly_pressed
      accessibilityState={{ disabled: true }}
      onPress={pulsar}
    >
      <Text>Ver marca</Text>
    </Pulsable>,
  )
  const fila = screen.getByTestId("fila")
  expect(fila).toBeDisabled()
  await fireEvent.press(fila)
  expect(pulsar).not.toHaveBeenCalled()
  expect(fila).not.toHaveStyle({ transform: [{ scale: 0.985 }] })
})

it("en la primera fila nativa el borde redondea únicamente las esquinas superiores", async () => {
  await render(
    <Pulsable style={[{ borderRadius: 8 }, { borderTopLeftRadius: 18, borderTopRightRadius: 18 }]}>
      <Text>Abrir fila</Text>
    </Pulsable>,
  )
  expect(screen.getByTestId("pulsable-borde", { includeHiddenElements: true })).toHaveStyle({
    borderRadius: 8,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  })
})

it.each([true, false])(
  "en web expone la selección y los paneles incluso con un valor negativo (%s)",
  (activo) => {
    for (const rol of ["switch", "radio", "checkbox"] as const) {
      expect(estadoWeb(rol, { checked: activo })).toEqual({ "aria-checked": activo })
    }
    expect(estadoWeb("button", { expanded: activo, busy: activo })).toEqual({
      "aria-expanded": activo,
      "aria-busy": activo,
    })
    expect(estadoWeb("tab", { selected: activo })).toEqual({ "aria-selected": activo })
    expect(estadoWeb("button", undefined)).toEqual({})
  },
)
