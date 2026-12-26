import { leerAlimentos } from "./pegar-alimentos"

it("acepta dos columnas de hoja de cálculo y cantidades libres sin alterar comas o paréntesis", () => {
  const filas = leerAlimentos(
    "\uFEFFAlimento\tCantidad\r\n Pan integral \t1,5 uds.\r\nPera\r\nCafé, molido\t(al gusto)\r\n",
    3,
  )
  expect(filas).toEqual({
    estado: "lista",
    filas: [
      { nombre: "Pan integral", cantidad: "1,5 uds." },
      { nombre: "Pera", cantidad: "" },
      { nombre: "Café, molido", cantidad: "(al gusto)" },
    ],
  })
})

it("el separador de móvil permite añadir una lista escrita sin añadir unidades", () => {
  expect(leerAlimentos("Manzana;2\n\nArroz;\nLegumbres", 5)).toEqual({
    estado: "lista",
    filas: [
      { nombre: "Manzana", cantidad: "2" },
      { nombre: "Arroz", cantidad: "" },
      { nombre: "Legumbres", cantidad: "" },
    ],
  })
})

it.each([
  ["Manzana\n\t2 ud", 2, /fila 2.*alimento/i],
  ["Kiwi;2;ud", 2, /fila 1.*columnas/i],
  ["Kiwi\n\nPera\nMango", 2, /3 alimentos.*2/i],
  ["X".repeat(81), 2, /fila 1.*80/i],
  ["A\t" + "1".repeat(41), 2, /fila 1.*40/i],
  ["A\n" + "\n".repeat(12000), 20, /larga/i],
] as const)(
  "rechaza toda la lista que no cabe o tiene una fila ambigua",
  (texto, espacio, esperado) => {
    expect(leerAlimentos(texto, espacio)).toMatchObject({
      estado: "error",
      mensaje: expect.stringMatching(esperado),
    })
  },
)
it("una cabecera sola y las líneas en blanco no generan alimentos fantasma", () => {
  expect(leerAlimentos(" \n\t \r\n Alimento;Cantidad ", 4)).toEqual({ estado: "vacio" })
})
