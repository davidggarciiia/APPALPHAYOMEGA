import type { DocumentoDieta } from "@alpha-omega/shared"
import { diasDeCompra, prepararCompra } from "./compra-modelo"

const plan: DocumentoDieta = {
  formato: 1,
  nombre: "Ejemplo de prueba",
  indicaciones: [],
  semana: ["a", "a", "b", "b", "b", "b", "b"],
  tiposDeDia: [
    {
      id: "a",
      nombre: "Oficina",
      objetivo: null,
      comidas: [
        {
          id: "desayuno",
          nombre: "Desayuno",
          indicacion: null,
          hora: null,
          forma: "alternativas",
          grupos: [
            {
              nombre: null,
              alternativas: [
                {
                  id: "p1",
                  titulo: "Tostada",
                  nota: null,
                  macros: null,
                  alimentos: [
                    { nombre: "Pan", cantidad: "1 ud" },
                    { nombre: "Tomate", cantidad: "al gusto" },
                  ],
                },
                {
                  id: "p2",
                  titulo: "Porción",
                  nota: null,
                  macros: null,
                  alimentos: [
                    { nombre: "Pan", cantidad: "1 ud" },
                    { nombre: "Fruta", cantidad: null },
                  ],
                },
              ],
            },
          ],
        },
        {
          id: "comida",
          nombre: "Comida",
          indicacion: null,
          hora: null,
          forma: "intercambio",
          columnas: [
            {
              nombre: "Base",
              alimentos: [
                { nombre: "Pan", cantidad: "70 g" },
                { nombre: "Arroz", cantidad: "(50 g)" },
              ],
            },
            { nombre: "Extra", alimentos: [{ nombre: "Aceite", cantidad: "al gusto" }] },
          ],
        },
      ],
    },
    {
      id: "b",
      nombre: "Casa",
      objetivo: { kcal: 2200, proteinaG: null, hidratosG: null, grasaG: null },
      comidas: [],
    },
    { id: "sin asignar", nombre: "Otro plan", objetivo: null, comidas: [] },
  ],
}

it("omite días de objetivo sin comidas y pide elegir entre alternativas y dentro de cada columna", () => {
  const dias = diasDeCompra(plan)
  expect(dias.map((d) => d.indice)).toEqual([0, 1])
  const compra = prepararCompra(dias, new Map())
  expect(compra.pendientes).toBe(4)
  expect(compra.productos).toHaveLength(0)
})

it("permite opciones distintas para cada fecha y conserva cantidades literales sin sumar ni inferir", () => {
  const dias = diasDeCompra(plan)
  const elecciones = new Map([
    [dias[0]!.grupos[0]!.id, 0],
    [dias[0]!.grupos[1]!.id, 1],
    [dias[1]!.grupos[0]!.id, 1],
    [dias[1]!.grupos[1]!.id, 0],
  ])
  const { productos, pendientes } = prepararCompra(dias, elecciones)
  expect(pendientes).toBe(0)
  expect(productos.map((p) => [p.nombre, p.cantidad, p.veces])).toEqual([
    ["Aceite", "al gusto", 2],
    ["Arroz", "(50 g)", 1],
    ["Fruta", null, 1],
    ["Pan", "1 ud", 2],
    ["Pan", "70 g", 1],
    ["Tomate", "al gusto", 1],
  ])
  const soloLunes = prepararCompra(dias.slice(0, 1), elecciones)
  expect(soloLunes.productos.find((p) => p.nombre === "Fruta")).toBeUndefined()
  expect(soloLunes.productos.find((p) => p.nombre === "Pan")?.clave).not.toBe(
    productos.find((p) => p.nombre === "Pan")?.clave,
  )
})

it("una selección fuera del grupo queda pendiente, nunca se sustituye por el primer valor", () => {
  const dias = diasDeCompra(plan).slice(0, 1)
  const compra = prepararCompra(
    dias,
    new Map([
      [dias[0]!.grupos[0]!.id, 42],
      [dias[0]!.grupos[1]!.id, 0],
    ]),
  )
  expect(compra.pendientes).toBe(1)
  expect(compra.productos).toEqual([])
})
