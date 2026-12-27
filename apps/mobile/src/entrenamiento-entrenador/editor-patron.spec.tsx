import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react-native"
import {
  catalogoEnMemoria,
  ejercicioDePrueba,
} from "../catalogo-ejercicios/pruebas/catalogo-en-memoria"
import { EditorPatron } from "./editor-patron"
import { nuevaSesion } from "./editor-modelo"

jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 18, left: 0 }),
}))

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

async function pulsar(name: string | RegExp): Promise<void> {
  await fireEvent.press(await screen.findByRole("button", { name }))
}

it("la plantilla se abre sin pedir el catálogo y conserva el origen de cada selección", async () => {
  const buscar = jest.spyOn(catalogo, "buscar")
  await render(<Rutina />)
  expect(buscar).not.toHaveBeenCalled()
  expect(screen.queryByLabelText("Buscar ejercicio para añadir")).toBeNull()
  await pulsar("Añadir ejercicios")
  await pulsar("Añadir Remo")
  expect(screen.getByText("✓ Añadido")).toBeOnTheScreen()
  await pulsar("Hecho")
  await pulsar("Añadir otra sesión")
  await pulsar("Añadir ejercicios")
  await screen.findByRole("button", { name: "Añadir Remo" })
  expect(screen.queryByText("Ya en la sesión")).toBeNull()
  await pulsar("Cerrar")
  await pulsar("Sesión anterior")
  await pulsar("Añadir ejercicios")
  expect(await screen.findByText("Ya en la sesión")).toBeOnTheScreen()
  await pulsar("Cerrar")
  await pulsar(/^Editar 1\. Remo/)
  await pulsar("Quitar Remo")
  expect(await screen.findByText("Remo · retirado")).toBeOnTheScreen()
  await pulsar("Añadir ejercicios")
  await screen.findByRole("button", { name: "Añadir Remo" })
  expect(screen.queryByText("Ya en la sesión")).toBeNull()
  await pulsar("Cerrar")
  await pulsar("Deshacer retirada de Remo")
  expect(await screen.findByRole("button", { name: /^Editar 1\. Remo/ })).toBeOnTheScreen()
  buscar.mockRestore()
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
  await pulsar("Añadir ejercicios")
  await pulsar("Añadir Remo")
  await pulsar("Hecho")
  await pulsar("Duplicar sesión")
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tirón (copia)")
  expect(screen.getByRole("button", { name: "Mar" })).toBeSelected()
  await pulsar(/^Editar 1\. Remo/)
  expect(screen.getByRole("button", { name: "Quitar Remo" })).toBeEnabled()
  await pulsar("Cerrar")
  await pulsar("Quitar esta sesión del plan")
  await fireEvent.changeText(screen.getByLabelText("Nombre de sesión"), "Tirón adaptado")
  await fireEvent.press(screen.getByRole("button", { name: "Deshacer retirada de sesión" }))
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tirón (copia)")
  await pulsar(/^Sesión 2 de 2/)
  await pulsar(/^Sesión 1 · Tirón adaptado/)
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

it("ordena dos apariciones de la misma ficha sin intercambiar sus objetivos", async () => {
  await render(<Rutina />)
  await pulsar("Añadir ejercicios")
  await pulsar("Añadir Remo")
  await pulsar("Añadir Remo")
  await pulsar("Hecho")
  for (const [numero, valor] of [
    [1, "8"],
    [2, "12"],
  ] as const) {
    await pulsar(new RegExp("^Editar " + numero + "\\. Remo"))
    await fireEvent.changeText(screen.getByLabelText("Repeticiones — Remo, serie 1"), valor)
    await pulsar("Listo")
  }
  await pulsar("Reordenar")
  expect(screen.getByRole("button", { name: "Subir Remo, posición 1" })).toBeDisabled()
  await pulsar("Subir Remo, posición 2")
  await pulsar("Terminar orden")
  expect(screen.getByRole("button", { name: /^Editar 1\. Remo, 1 × 12 rep/ })).toBeOnTheScreen()
  expect(screen.getByRole("button", { name: /^Editar 2\. Remo, 1 × 8 rep/ })).toBeOnTheScreen()
})

it("permite ir a la sesión 14 y distinguir dos sesiones con el mismo nombre y día", async () => {
  function Extensa(): React.JSX.Element {
    const [sesiones, cambiar] = useState(() =>
      Array.from({ length: 14 }, (_, i) => ({
        ...nuevaSesion(),
        nombre: "Tren superior",
        diaSemana: (i % 7) + 1,
      })),
    )
    return <EditorPatron sesiones={sesiones} cambiar={cambiar} catalogo={catalogo} />
  }
  await render(<Extensa />)
  expect(screen.getByRole("button", { name: "Sesión anterior" })).toBeDisabled()
  expect(screen.queryByRole("button", { name: "Duplicar sesión" })).toBeNull()
  await pulsar(/^Sesión 1 de 14/)
  expect(screen.getByRole("button", { name: /^Sesión 1 · Tren superior. Lunes/ })).toBeSelected()
  await pulsar(/^Sesión 14 · Tren superior. Domingo/)
  expect(screen.queryByLabelText("Nombre de sesión")).toBeNull()
  await pulsar("Nombre y día de la sesión")
  expect(screen.getByRole("button", { name: "Sesión siguiente" })).toBeDisabled()
  await fireEvent.changeText(screen.getByLabelText("Nombre de sesión"), "Último día")
  await pulsar("Sesión anterior")
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Tren superior")
  await pulsar("Sesión siguiente")
  expect(screen.getByLabelText("Nombre de sesión")).toHaveDisplayValue("Último día")
})
