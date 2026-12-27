import { PrescripcionSchema, type EjercicioPrescrito } from "@alpha-omega/shared"
import { fireEvent, render, screen } from "@testing-library/react-native"
import { PautaDelDia } from "./rutina"
import { ordenarPauta, filtrarPauta } from "./filas-de-pauta"
import { resumenDePauta } from "./resumen-de-pauta"

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}))

const id = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const variable: EjercicioPrescrito = {
  id: id(1),
  ejercicioId: id(2),
  nombre: "Remo con barra",
  indicaciones: null,
  rir: { min: 1, max: 2 },
  descanso: "90 s",
  series: [
    { id: id(3), tipoMedicion: "repeticiones", pesoKg: 42.5, repeticiones: 8 },
    { id: id(4), tipoMedicion: "repeticiones", pesoKg: 45, repeticiones: 9, repeticionesMax: 11 },
    { id: id(5), tipoMedicion: "repeticiones", pesoKg: 47.5, repeticiones: 6 },
  ],
}
const tiempo: EjercicioPrescrito = {
  ...variable,
  series: [
    { id: id(6), tipoMedicion: "tiempo", pesoKg: null, segundos: 40 },
    { id: id(7), tipoMedicion: "tiempo", pesoKg: null, segundos: 20 },
  ],
}
const distancia: EjercicioPrescrito = {
  ...variable,
  series: [
    { id: id(8), tipoMedicion: "distancia", pesoKg: 12, metros: 15 },
    { id: id(9), tipoMedicion: "distancia", pesoKg: 12, metros: 25 },
  ],
}
it("resume sin confundir repeticiones, rangos, kilos, metros, tiempos ni series mixtas", () => {
  expect(resumenDePauta(variable)).toEqual({
    variable: true,
    dosis: "6–11 rep",
    carga: "42,5–47,5 kg",
  })
  expect(resumenDePauta(tiempo)).toEqual({ variable: true, dosis: "20–40 s", carga: null })
  expect(resumenDePauta(distancia)).toEqual({ variable: true, dosis: "15–25 m", carga: "12 kg" })
  expect(resumenDePauta({ ...variable, series: [...tiempo.series, ...distancia.series] })).toEqual({
    variable: true,
    dosis: "Series mixtas",
    carga: "Carga variable",
  })
  expect(resumenDePauta({ ...variable, dosis: "Por lado" }).dosis).toBe("Por lado")
  expect(
    resumenDePauta({
      ...variable,
      series: variable.series.map((s) => ({
        id: s.id,
        tipoMedicion: "repeticiones",
        pesoKg: 0,
        repeticiones: 10,
      })),
    }),
  ).toEqual({ variable: false, dosis: "3×10", carga: "0 kg" })
})
it("las series con las mismas repeticiones y cargas distintas también pueden consultarse", () => {
  const base = variable.series[0]!
  expect(
    resumenDePauta({ ...variable, series: [base, { ...base, id: id(7), pesoKg: 30 }] }),
  ).toMatchObject({ variable: true, dosis: "2×8", carga: "30–42,5 kg" })
})
it("mantiene 30 series variables fuera del árbol hasta abrir y distingue técnica de desglose", async () => {
  const ejercicio = {
    ...variable,
    series: Array.from({ length: 30 }, (_, i) => ({ ...variable.series[i % 3]!, id: id(i + 21) })),
  }
  const prescripcion = PrescripcionSchema.parse({ nombre: "Espalda", ejercicios: [ejercicio] })
  const elegir = jest.fn()
  await render(
    <PautaDelDia prescripcion={prescripcion} elegir={elegir} accion="Ver técnica" desglose />,
  )
  expect(screen.getByText("6–11 rep")).toBeOnTheScreen()
  expect(screen.queryByText("Serie 1")).toBeNull()
  await fireEvent.press(screen.getByRole("button", { name: "Ver las 30 series de Remo con barra" }))
  expect(elegir).not.toHaveBeenCalled()
  expect(screen.getByText("Serie 30")).toBeOnTheScreen()
  expect(screen.getAllByText("42,5 kg × 8")).toHaveLength(10)
  expect(screen.getAllByText("45 kg × 9–11")).toHaveLength(10)
  expect(screen.getAllByText("47,5 kg × 6")).toHaveLength(10)
  await fireEvent.press(screen.getByRole("button", { name: "Cerrar" }))
  await screen.findByRole("button", { name: /^Remo con barra,.*Ver técnica/ })
  await fireEvent.press(screen.getByRole("button", { name: /^Remo con barra,.*Ver técnica/ }))
  expect(elegir).toHaveBeenCalledWith(ejercicio)
})

it("conserva el número de la guía y la carga correcta aunque se repita un ejercicio", async () => {
  const inicio = { ...tiempo, id: id(15), seccion: "calentamiento" }
  const final = { ...distancia, id: id(16), seccion: "final" }
  const prescripcion = PrescripcionSchema.parse({
    nombre: "Espalda",
    ejercicios: [variable, final, inicio],
  })
  const filas = ordenarPauta(prescripcion)
  expect(filas.map((f) => [f.ejercicio.id, f.numero, f.repetido])).toEqual([
    [inicio.id, 1, true],
    [variable.id, 2, true],
    [final.id, 3, true],
  ])
  expect(filtrarPauta(filas, " barra   rémo ").map((f) => f.numero)).toEqual([1, 2, 3])
  expect(filtrarPauta(filas, "final remo")).toEqual([filas[2]])
  expect(filtrarPauta(filas, " 02 ")).toEqual([filas[1]])
  expect(filtrarPauta(filas, "4")).toEqual([])
  expect(filtrarPauta(filas, "  ")).toBe(filas)
  const elegir = jest.fn()
  await render(
    <PautaDelDia prescripcion={prescripcion} elegir={elegir} accion="Ver técnica" desglose />,
  )
  await fireEvent.press(
    screen.getByRole("button", { name: /^Remo con barra, ejercicio 1,.*Ver técnica/ }),
  )
  expect(elegir).toHaveBeenCalledWith(inicio)
  await fireEvent.press(
    screen.getByRole("button", { name: "Ver las 3 series de Remo con barra, ejercicio 2" }),
  )
  expect(screen.getByText(/^Ejercicio 2 · 3 series/)).toBeOnTheScreen()
  expect(screen.getByText("45 kg × 9–11")).toBeOnTheScreen()
  expect(screen.queryByText("40 s")).toBeNull()
})
