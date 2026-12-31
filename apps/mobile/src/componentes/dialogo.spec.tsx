import { act, fireEvent, render, screen, within } from "@testing-library/react-native"
import { AccessibilityInfo, Text } from "react-native"

import { Dialogo } from "./dialogo"

it("pone título, contenido y botones en una zona desplazable que no pierde los toques", async () => {
  await render(
    <Dialogo
      visible
      titulo="Añadir medida"
      texto="Las de hoy."
      confirmar="Guardar"
      cancelar="Cancelar"
      alConfirmar={jest.fn()}
      alCancelar={jest.fn()}
    >
      <Text>Campo de ejemplo</Text>
    </Dialogo>,
  )
  const desplazable = screen.getByTestId("dialogo-desplazable")
  // Con teclado abierto o letra grande, todo se alcanza deslizando; un toque en un
  // botón con el teclado abierto no se gasta en cerrarlo.
  expect(desplazable.props.keyboardShouldPersistTaps).toBe("handled")
  expect(within(desplazable).getByRole("header", { name: "Añadir medida" })).toBeOnTheScreen()
  expect(within(desplazable).getByText("Campo de ejemplo")).toBeOnTheScreen()
  expect(within(desplazable).getByRole("button", { name: "Guardar" })).toBeOnTheScreen()
  expect(within(desplazable).getByRole("button", { name: "Cancelar" })).toBeOnTheScreen()
})

it("si se pueden perder cambios, la primera acción conserva el borrador", async () => {
  const seguir = jest.fn(),
    salir = jest.fn()
  await render(
    <Dialogo
      visible
      descarte
      titulo="¿Salir sin guardar?"
      texto="Tienes cambios sin guardar."
      confirmar="Salir sin guardar"
      cancelar="Seguir editando"
      alConfirmar={salir}
      alCancelar={seguir}
    />,
  )
  const opciones = screen.getAllByRole("button")
  expect(opciones[0]).toBe(screen.getByRole("button", { name: "Seguir editando" }))
  await fireEvent.press(opciones[0]!)
  expect(seguir).toHaveBeenCalledTimes(1)
  expect(salir).not.toHaveBeenCalled()
  await fireEvent.press(opciones[1]!)
  expect(salir).toHaveBeenCalledTimes(1)
})

it("al cancelar se despide con lo último que mostraba y sin aceptar más toques", async () => {
  jest.useFakeTimers()
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false)
  const vista = (visible: boolean, texto: string) => (
    <Dialogo
      visible={visible}
      titulo="¿Eliminar este registro?"
      texto={texto}
      confirmar="Eliminar"
      cancelar="Cancelar"
      alConfirmar={jest.fn()}
      alCancelar={jest.fn()}
    />
  )
  const v = await render(vista(true, "Peso 78,6 kg"))
  await act(async () => undefined)
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  await v.rerender(vista(false, ""))
  // Se ve, pero el lector de pantalla ya no lo encuentra.
  expect(screen.queryByText("Peso 78,6 kg")).toBeNull()
  expect(screen.getByText("Peso 78,6 kg", { includeHiddenElements: true })).toBeOnTheScreen()
  expect(screen.getByTestId("dialogo-esquiva-teclado").props.pointerEvents).toBe("none")
  await act(() => jest.advanceTimersByTime(130))
  expect(screen.queryByText("Peso 78,6 kg", { includeHiddenElements: true })).toBeNull()
  jest.useRealTimers()
  jest.restoreAllMocks()
})
