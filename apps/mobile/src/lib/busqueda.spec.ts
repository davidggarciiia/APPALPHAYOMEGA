import { buscarEjercicios, normalizar } from "./busqueda"

const indice = [
  "Remo al mentón con barra",
  "Remo con barra (variante 2)",
  "Remo con barra",
  "Remo con barra",
  "Remos con barras",
  "Remo con mancuerna",
].map((n, id) => ({ clave: normalizar(n), id }))
const ids = (texto: string) => buscarEjercicios(indice, texto).map((e) => e.id)
it("mantiene el orden de origen sin búsqueda, sin copiar otra lista", () => {
  expect(buscarEjercicios(indice, "  ")).toBe(indice)
})
it.each(["barra remo", "REMO  CON   BARRA", "remo barra", "con remo barra"])(
  "eleva primero las coincidencias directas de %s y conserva los dos ID",
  (texto) => {
    expect(ids(texto)).toEqual([2, 3, 0, 1, 4])
  },
)
it("respeta términos que distinguen variantes y mantiene las coincidencias parciales", () => {
  expect(ids("menton barra")).toEqual([0])
  expect(ids("barra variante")).toEqual([1])
  expect(ids("manc rem")).toEqual([5])
  expect(ids("barra 3")).toEqual([])
})
it("las partículas no introducen coincidencias ni alteran la negación", () => {
  const opciones = [{ clave: "press sin banco" }, { clave: "press con banco" }]
  expect(buscarEjercicios(opciones, "press banco")).toEqual([opciones[1], opciones[0]])
  expect(buscarEjercicios(opciones, "press con banco")).toEqual([opciones[1]])
  expect(buscarEjercicios(opciones, "sin banco")).toEqual([opciones[0]])
})
