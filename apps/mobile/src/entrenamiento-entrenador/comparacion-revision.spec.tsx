import type { ComparacionRevision } from "@alpha-omega/shared"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { ErrorDePermiso, ErrorDelServidor } from "../lib/http"
import { CompararSeries, leerComparacion } from "./comparacion-revision"

const respuesta: ComparacionRevision = {
  sesionId: "actual",
  revisionPrescripcion: 2,
  ejercicios: [
    {
      ejercicioId: "remo",
      serieId: "tercera",
      estado: "Progresa",
      marcas: [
        { fecha: "2026-10-19", pesoKg: 45, repeticiones: 8, rir: 0 },
        { fecha: "2026-10-12", pesoKg: 42.5, repeticiones: 9, rir: 5 },
        { fecha: "2026-10-05", pesoKg: 40, repeticiones: 10, rir: null },
      ],
    },
  ],
}

it("abre solo las referencias de la serie y distingue cero, cinco o más y sin registrar", async () => {
  await render(<CompararSeries nombre="Remo" datos={respuesta.ejercicios[0]!} />)
  expect(screen.getByText("Anterior · 42,5 kg × 9")).toBeOnTheScreen()
  expect(screen.queryByText("RIR 0")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: /Progresa en Remo/ }))
  expect(screen.getByRole("button", { expanded: true })).toBeOnTheScreen()
  expect(
    screen.getByRole("text", { name: /Sesión revisada, .*45 kg × 8, RIR 0/ }),
  ).toBeOnTheScreen()
  expect(screen.getByRole("text", { name: /42,5 kg × 9, RIR 5 o más/ })).toBeOnTheScreen()
  expect(screen.getByRole("text", { name: /40 kg × 10, RIR sin registrar/ })).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole("button", { expanded: true }))
  expect(screen.queryByText("Mejor serie por sesión")).toBeNull()
})

it("usa el resumen y no pide resultados completos ni si la revisión cambia o se abandona", async () => {
  const controlador = new AbortController()
  const comparacion = jest.fn(async () => respuesta)
  const resultados = jest.fn(async () => ({ resultados: [] }))
  const leer = (id: string, rev: number) =>
    leerComparacion({ comparacion, resultados }, "persona", id, rev, controlador.signal)
  expect(await leer("actual", 2)).toEqual(respuesta.ejercicios)
  expect(await leer("actual", 1)).toEqual([])
  expect(await leer("otra", 2)).toEqual([])
  controlador.abort()
  expect(await leer("actual", 2)).toEqual([])
  expect(comparacion).toHaveBeenCalledTimes(3)
  expect(resultados).not.toHaveBeenCalled()
})

it("solo usa la lectura anterior ante un 404 de compatibilidad", async () => {
  const resultados = jest.fn(async () => ({ resultados: [] }))
  const leer = (error: Error) =>
    leerComparacion(
      {
        resultados,
        comparacion: async () => {
          throw error
        },
      },
      "persona",
      "sesion",
      0,
      new AbortController().signal,
    )
  await expect(leer(new ErrorDePermiso())).rejects.toBeInstanceOf(ErrorDePermiso)
  await expect(leer(new ErrorDelServidor(500))).rejects.toBeInstanceOf(ErrorDelServidor)
  expect(resultados).not.toHaveBeenCalled()
  await expect(leer(new ErrorDelServidor(404))).resolves.toEqual([])
  expect(resultados).toHaveBeenCalledWith(
    "persona",
    60,
    expect.objectContaining({ aborted: false }),
  )
})
