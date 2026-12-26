import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react-native"
import {
  catalogoEnMemoria,
  ejercicioDePrueba,
} from "../catalogo-ejercicios/pruebas/catalogo-en-memoria"
import { EditorPatron } from "./editor-patron"
import { nuevaSesion } from "./editor-modelo"

jest.mock("expo-crypto", () => ({
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}))

const catalogo = catalogoEnMemoria([
  ejercicioDePrueba("10000000-0000-4000-8000-000000000001", "Remo", "espalda"),
])

function Rutina(): React.JSX.Element {
  const [sesiones, cambiar] = useState(() => [nuevaSesion()])
  return <EditorPatron sesiones={sesiones} cambiar={cambiar} catalogo={catalogo} />
}

it("las marcas del selector siguen la sesión y desaparecen al quitar una prescripción", async () => {
  await render(<Rutina />)
  await fireEvent.press(await screen.findByRole("button", { name: "Añadir Remo" }))
  expect(screen.getByText("✓ Añadido")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Añadir otra sesión" }))
  await screen.findByRole("button", { name: "Añadir Remo" })
  expect(screen.queryByText("✓ Añadido")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Sesión 1" }))
  await screen.findByRole("button", { name: "Añadir Remo" })
  expect(screen.getByText("✓ Añadido")).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { name: "Quitar Remo" }))
  expect(screen.queryByText("✓ Añadido")).toBeNull()
})

it("el día se anuncia como elegido, con una única selección y sin depender del color", async () => {
  await render(<Rutina />)
  expect(screen.getByRole("button", { name: "Lun" })).toBeSelected()
  await fireEvent.press(screen.getByRole("button", { name: "Mié" }))
  expect(screen.getByRole("button", { name: "Mié" })).toBeSelected()
  expect(screen.getByRole("button", { name: "Lun" })).not.toBeSelected()
  expect(screen.getByText("Miércoles")).toBeOnTheScreen()
})

it("duplica una sesión a un día libre y recupera una retirada sin perder los demás cambios", async () => {
  await render(<Rutina />)
  await fireEvent.changeText(screen.getByLabelText("Nombre de sesión"), "Tirón")
  await fireEvent.press(await screen.findByRole("button", { name: "Añadir Remo" }))
  await fireEvent.press(screen.getByRole("button", { name: "Duplicar sesión" }))
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tirón (copia)")
  expect(screen.getByRole("button", { name: "Mar" })).toBeSelected()
  expect(screen.getByRole("button", { name: "Quitar Remo" })).toBeEnabled()
  await fireEvent.press(screen.getByRole("button", { name: "Quitar esta sesión del plan" }))
  await fireEvent.changeText(screen.getByLabelText("Nombre de sesión"), "Tirón adaptado")
  await fireEvent.press(screen.getByRole("button", { name: "Deshacer retirada de sesión" }))
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tirón (copia)")
  await fireEvent.press(screen.getByRole("button", { name: "Sesión 1 · Tirón adaptado" }))
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tirón adaptado")
})

it("proponer otro día evita apilar todas las sesiones en lunes", async () => {
  await render(<Rutina />)
  await fireEvent.press(screen.getByRole("button", { name: "Dom" }))
  await fireEvent.press(screen.getByRole("button", { name: "Añadir otra sesión" }))
  expect(screen.getByRole("button", { name: "Lun" })).toBeSelected()
  await fireEvent.press(screen.getByRole("button", { name: "Añadir otra sesión" }))
  expect(screen.getByRole("button", { name: "Mar" })).toBeSelected()
})
