import { fireEvent, render, screen } from "@testing-library/react-native"
import { DocumentoDietaSchema, type BorradorDieta } from "@alpha-omega/shared"
import { PautaNutricion } from "./pauta"

it.each([
  ["2 g al día", "Creatina monohidrato, 2 g al día"],
  [null, "Creatina monohidrato"],
])("muestra la dosis %s de creatina guardada sin inventar otra", async (dosis, etiqueta) => {
  const documento = DocumentoDietaSchema.parse({
    formato: 1,
    nombre: "Objetivo diario",
    tiposDeDia: [
      {
        id: "10000000-0000-4000-8000-000000000001",
        nombre: "Todos",
        objetivo: { kcal: 2000, hidratosG: 225, proteinaG: 125, grasaG: 67 },
        comidas: [],
      },
    ],
    semana: Array(7).fill("10000000-0000-4000-8000-000000000001"),
    indicaciones: [],
    suplementos: [{ nombre: "Creatina monohidrato", dosis }],
  })
  const base: BorradorDieta = {
    id: "10000000-0000-4000-8000-000000000002",
    clienteId: "10000000-0000-4000-8000-000000000003",
    revision: 1,
    documento,
    actualizadoEn: "2026-10-01T12:00:00.000Z",
  }
  await render(
    <PautaNutricion
      nombre="Cliente"
      base={base}
      medidas={null}
      resumen={null}
      alCambiar={() => undefined}
    />,
  )
  expect(screen.getByRole("switch", { name: etiqueta })).toBeTruthy()
})

it("carga los objetivos del tipo elegido, pero conserva las ediciones al cambiar de destino", async () => {
  const tiposDeDia = ["Entreno", "Descanso"].map((nombre, i) => ({
    id: "10000000-0000-4000-8000-00000000000" + (i + 1),
    nombre,
    comidas: [],
    margenKcal: 50 + 50 * i,
    objetivo: { kcal: 2200 - 300 * i, hidratosG: null, proteinaG: null, grasaG: null },
  }))
  const base: BorradorDieta = {
    id: "10000000-0000-4000-8000-000000000003",
    clienteId: "10000000-0000-4000-8000-000000000004",
    revision: 1,
    actualizadoEn: "2026-10-01T12:00:00.000Z",
    documento: {
      formato: 1,
      nombre: "Semana",
      tiposDeDia,
      semana: [0, 1, 0, 1, 0, 1, 1].map((n) => tiposDeDia[n]!.id),
      indicaciones: [],
    },
  }
  await render(
    <PautaNutricion
      nombre="Cliente"
      base={base}
      medidas={null}
      resumen={null}
      alCambiar={() => undefined}
    />,
  )
  await fireEvent.press(screen.getByRole("radio", { name: "Solo Descanso" }))
  expect(screen.getByLabelText("Calorías del objetivo")).toHaveDisplayValue("1900")
  expect(screen.getByLabelText("Margen del rango en kcal")).toHaveDisplayValue("100")
  expect(screen.getByRole("radio", { name: "Solo kcal" })).toBeChecked()
  expect(screen.queryByLabelText("Porcentaje de hidratos")).toBeNull()
  await fireEvent.press(screen.getByRole("radio", { name: "Porcentajes" }))
  await fireEvent.changeText(screen.getByLabelText("Calorías del objetivo"), "2100")
  await fireEvent.press(screen.getByRole("radio", { name: "Todos los tipos" }))
  expect(screen.getByLabelText("Calorías del objetivo")).toHaveDisplayValue("2100")
  expect(screen.getByRole("radio", { name: "Porcentajes" })).toBeChecked()
})
