import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { StyleSheet } from "react-native"
import type { Molestia } from "@alpha-omega/shared"

import { DialogoResponder, RequiereAtencion, textoDeMolestia } from "./atencion"

jest.mock("../../componentes/iconos", () => ({ Icono: () => null }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}))

const molestia = (id: string): Molestia =>
  ({
    id,
    nivel: "ambar",
    zona: "otra",
    intensidad: 5,
    sintomas: [],
    ejercicio: null,
    serie: null,
    nota: null,
    estado: "abierta",
  }) as unknown as Molestia

const CAMPO = "Respuesta para el cliente"

it("Responder tiene una caja propia de al menos 44 px de alto", async () => {
  const responder = jest.fn()
  await render(
    <RequiereAtencion
      molestias={[molestia("a")]}
      semana={[]}
      responder={responder}
      verSesiones={jest.fn()}
    />,
  )
  const boton = screen.getByRole("button", { name: /^Responder:/ })
  const estilo = StyleSheet.flatten(boton.props.style)
  expect(estilo.minHeight).toBeGreaterThanOrEqual(44)
  await fireEvent.press(boton)
  expect(responder).toHaveBeenCalledWith(molestia("a"))
})

it("Resumen mantiene abiertas las molestias atendibles y enlaza a su sesión; una respuesta atendida retira el aviso", async () => {
  const responder = jest.fn()
  const verSesiones = jest.fn()
  const abierta = { ...molestia("a"), sesionId: "sesion-a" }
  const vista = (estado: Molestia) => (
    <RequiereAtencion
      molestias={[estado]}
      semana={[]}
      responder={responder}
      verSesiones={verSesiones}
    />
  )
  await render(vista(abierta))
  expect(screen.getByText("Molestia ámbar en otra zona")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Ver sesión" }))
  expect(verSesiones).toHaveBeenCalledWith("sesion-a")
  await fireEvent.press(screen.getByRole("button", { name: /^Responder:/ }))
  expect(responder).toHaveBeenCalledWith(abierta)
  await screen.rerender(vista({ ...abierta, estado: "atendida", respuesta: "Reduce la carga" }))
  expect(screen.queryByText("Requiere tu atención")).toBeNull()
})

it("no ocupa espacio de atención cuando no hay molestias ni señales", async () => {
  await render(
    <RequiereAtencion molestias={[]} semana={[]} responder={jest.fn()} verSesiones={jest.fn()} />,
  )
  expect(screen.queryByText("Requiere tu atención")).toBeNull()
  expect(screen.queryByText(/Nada pendiente/)).toBeNull()
})

it("responder usa una hoja accesible y conserva el límite de 1000 caracteres", async () => {
  await render(
    <DialogoResponder molestia={molestia("a")} cerrar={jest.fn()} responder={jest.fn()} />,
  )
  expect(screen.getByTestId("hoja-modal").props.animationType).toBe("none")
  expect(screen.getByLabelText(CAMPO).props.maxLength).toBe(1000)
})

/**
 * Lo que se escribe para una molestia es una indicación de salud: no puede
 * aparecer ya escrito, y mandarse, en la respuesta a otra molestia.
 */
it("cancelar vacía lo escrito: la respuesta a una molestia no pasa a la siguiente", async () => {
  const cerrar = jest.fn()
  const responder = jest.fn(async () => undefined)
  const dialogo = (m: Molestia | null): React.JSX.Element => (
    <DialogoResponder molestia={m} cerrar={cerrar} responder={responder} />
  )
  await render(dialogo(molestia("a")))
  await fireEvent.changeText(screen.getByLabelText(CAMPO), "baja a 22 kg")
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  expect(cerrar).toHaveBeenCalledTimes(1)

  await screen.rerender(dialogo(null))
  await screen.rerender(dialogo(molestia("b")))
  expect(screen.getByLabelText(CAMPO).props.value).toBe("")
  expect(responder).not.toHaveBeenCalled()
})

it("un error de envío se conserva para reintentar, pero se limpia al cancelar", async () => {
  const responder = jest.fn(async () => {
    throw new Error("sin red")
  })
  await render(
    <DialogoResponder molestia={molestia("a")} cerrar={jest.fn()} responder={responder} />,
  )
  await fireEvent.changeText(screen.getByLabelText(CAMPO), "descansa 3 días")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar respuesta" }))
  expect(await screen.findByRole("alert")).toBeOnTheScreen()
  expect(screen.getByLabelText(CAMPO).props.value).toBe("descansa 3 días")
  await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }))
  expect(screen.queryByRole("alert")).toBeNull()
})

it("si se cambia de molestia, una respuesta tardía no cierra ni borra lo que se escribe en la siguiente", async () => {
  let resolver!: () => void
  const cerrar = jest.fn()
  const responder = jest.fn(
    () =>
      new Promise<void>((fin) => {
        resolver = fin
      }),
  )
  const editar = (id: string) => (
    <DialogoResponder molestia={molestia(id)} cerrar={cerrar} responder={responder} />
  )
  await render(editar("a"))
  await fireEvent.changeText(screen.getByLabelText(CAMPO), "Primer texto")
  await fireEvent.press(screen.getByRole("button", { name: "Enviar respuesta" }))
  await screen.rerender(editar("b"))
  expect(screen.getByLabelText(CAMPO)).toHaveProp("editable", true)
  expect(screen.getByLabelText(CAMPO)).toHaveDisplayValue("")
  await fireEvent.changeText(screen.getByLabelText(CAMPO), "Texto del segundo aviso")
  await act(async () => resolver())
  expect(cerrar).not.toHaveBeenCalled()
  expect(screen.getByLabelText(CAMPO)).toHaveDisplayValue("Texto del segundo aviso")
})
it("al responder se ve la zona correcta y el campo no propone una carga", async () => {
  const dato = { ...molestia("m"), zona: "muneca" as const, ejercicio: "Remo", serie: 2 }
  await render(<DialogoResponder molestia={dato} cerrar={jest.fn()} responder={jest.fn()} />)
  expect(screen.getByText("Molestia ámbar en la muñeca")).toBeOnTheScreen()
  expect(screen.getByLabelText(CAMPO)).toHaveProp("autoFocus", true)
  expect(screen.getByLabelText(CAMPO).props.placeholder).not.toContain("kg")
  expect(textoDeMolestia({ ...dato, zona: "lumbar" }).titulo).toBe(
    "Molestia ámbar en la zona lumbar",
  )
})
