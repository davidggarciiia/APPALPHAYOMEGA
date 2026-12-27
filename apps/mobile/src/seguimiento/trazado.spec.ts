import { crearTrazo, masCercano, puntosDeTrazo } from "./trazado"

it("mantiene los extremos de cada columna en el orden de las tomas", () => {
  const linea = Array.from({ length: 5000 }, (_, i) => ({
    x: i / 50,
    y: (i % 2 === 0 ? 1 : -1) * Math.round(Math.sin(i * 0.32) * 100),
  }))
  const reducida = puntosDeTrazo(linea, 100)
  expect(reducida.length).toBeLessThanOrEqual(400)
  expect(reducida[0]).toBe(linea[0])
  expect(reducida.at(-1)).toBe(linea.at(-1))
  const orden = reducida.map((p) => linea.indexOf(p))
  expect(orden).toEqual([...new Set(orden)].sort((a, b) => a - b))
  for (let i = 0; i < 100; i++) {
    const reales = linea.slice(50 * i, 50 * (i + 1)).map((p) => p.y)
    const columna = reducida.filter((p) => Math.floor(p.x) === i).map((p) => p.y)
    expect([Math.min(...columna), Math.max(...columna)]).toEqual([
      Math.min(...reales),
      Math.max(...reales),
    ])
  }
  expect(masCercano(linea, linea[2345]!.x, 4)).toBe(2345)
})

it("no cambia la fecha al tocar un valle y desambigua dos registros de la misma fecha", () => {
  const linea = [
    { x: 1, y: 20 },
    { x: 2, y: 100 },
    { x: 2, y: 200 },
    { x: 3, y: 20 },
  ]
  expect(masCercano(linea, 2, 20)).toBe(1)
  expect(masCercano(linea, 2, 180)).toBe(2)
  expect(masCercano(linea, 2.7, 200)).toBe(3)
  expect(masCercano(linea, NaN, 25)).toBe(-1)
  expect(masCercano([], 5, 5)).toBe(-1)
})

it("no cambia los trazos cortos y evita generar un SVG antes de conocer su ancho", () => {
  const linea = [
    { x: 1.123456, y: 2 },
    { x: 4.123456, y: 6 },
  ]
  expect(puntosDeTrazo(linea, 250)).toBe(linea)
  expect(crearTrazo(linea, 250)).toEqual({ trazo: "M1.12 2 L4.12 6", longitud: 5 })
  expect(crearTrazo(linea, 0)).toEqual({ trazo: "", longitud: 0 })
})
