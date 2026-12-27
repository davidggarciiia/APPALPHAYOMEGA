import { fireEvent, render, screen } from "@testing-library/react-native"
import type { EjercicioPrescrito, GrupoMuscular } from "@alpha-omega/shared"
import { desdePrescripcion } from "../registro-modelo"
import { buscarEnSesion } from "../buscar-en-sesion"
import { filasDeSesion } from "./selector-sesion"
import { EjerciciosDeSesion } from "./ejercicios-de-sesion"

const preparar = (cantidad: number) => {
  const orden = Array.from({ length: cantidad }, (_, i): EjercicioPrescrito => ({
    id: "puesto-" + (i + 1),
    ejercicioId: i === 1 ? "press" : "sentadilla",
    nombre: i === 1 ? "Press de banca" : "Sentadilla frontal con barra",
    indicaciones: null,
    seccion: i === 0 ? "calentamiento" : i === cantidad - 1 ? "final" : "principal",
    series: [{ id: "s" + i, tipoMedicion: "repeticiones", pesoKg: 45 + i, repeticiones: 8 }],
  }))
  const series = desdePrescripcion({ nombre: "Rutina", ejercicios: orden }).series
  const zonas = new Map<string, GrupoMuscular>([
    ["sentadilla", "cuadriceps"],
    ["press", "pecho"],
  ])
  return { orden, series, zonas, indice: 0, circuito: undefined, elegir: jest.fn() }
}

it("el número identifica una única aparición y admite tildes, músculos y secciones sin perder el orden", () => {
  const { orden, series, zonas } = preparar(40)
  const filas = filasDeSesion(orden, zonas, series, undefined)
  expect(buscarEnSesion(filas, " 1 ")).toEqual([filas[0]])
  expect(buscarEnSesion(filas, "010")).toEqual([filas[9]])
  expect(buscarEnSesion(filas, "41")).toEqual([])
  expect(buscarEnSesion(filas, "CUADRÍCEPS final")).toEqual([filas[39]])
  expect(buscarEnSesion(filas, "barra  frontal").map((f) => f.numero)).toEqual([
    1,
    ...Array.from({ length: 38 }, (_, i) => i + 3),
  ])
  expect(buscarEnSesion(filas, "pecho banca")).toEqual([filas[1]])
  expect(buscarEnSesion(filas, " ")).toBe(filas)
})

it("encuentra la posición 40, conserva su carga y cambia solo al tocar la fila", async () => {
  const props = preparar(40)
  await render(<EjerciciosDeSesion {...props} />)
  const busqueda = screen.getByLabelText("Buscar en esta sesión")
  await fireEvent.changeText(busqueda, "40")
  expect(screen.getByText("1.ª serie · 84 kg × 8")).toBeOnTheScreen()
  expect(screen.queryByText("1.ª serie · 45 kg × 8")).toBeNull()
  expect(props.elegir).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByRole("button", { name: /^40\. Sentadilla frontal/ }))
  expect(props.elegir).toHaveBeenCalledWith(props.orden[39])
  expect(props.series.every((s) => !s.hecha)).toBe(true)
})

it("incluye solo pendientes al filtrar y recupera la lista cuando se termina la última", async () => {
  const props = preparar(10)
  props.series[1]!.hecha = true
  props.series[2]!.omitida = true
  const vista = await render(<EjerciciosDeSesion {...props} />)
  await fireEvent.press(screen.getByRole("tab", { name: "Pendientes (8)" }))
  expect(screen.queryByText("2. Press de banca")).toBeNull()
  expect(screen.queryByText("3. Sentadilla frontal con barra")).toBeNull()
  await fireEvent.changeText(screen.getByLabelText("Buscar en esta sesión"), "pecho")
  expect(screen.getByText(/Prueba en Todos/)).toBeOnTheScreen()
  await vista.rerender(
    <EjerciciosDeSesion
      {...props}
      series={props.series.map((s) => (s.omitida ? s : { ...s, hecha: true }))}
    />,
  )
  expect(screen.getByText("2. Press de banca")).toBeOnTheScreen()
  expect(screen.queryByRole("tab", { name: /Pendientes/ })).toBeNull()
  expect(props.elegir).not.toHaveBeenCalled()
})

it("usa la lista directa para las sesiones de pocos ejercicios", async () => {
  await render(<EjerciciosDeSesion {...preparar(5)} />)
  expect(screen.queryByLabelText("Buscar en esta sesión")).toBeNull()
  expect(screen.getAllByRole("button")).toHaveLength(5)
})
