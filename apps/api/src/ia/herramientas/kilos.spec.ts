import { avisosDeKilos, type Punto } from "./kilos.js"

const PRESS = "press"
const nombres = new Map([[PRESS, "Press de banca con barra"]])
const reciente: Punto = { fecha: "2026-12-28", pesoKg: 87.5, repeticiones: 6, estimado: 105 }
const con = (...kilos: (number | null)[]) =>
  kilos.map((pesoKg, i) => ({
    ejercicioId: PRESS,
    series: [{ id: String(i), tipoMedicion: "repeticiones" as const, pesoKg, repeticiones: 8 }],
  }))

describe("Kilos que no cuadran", () => {
  it("compara la serie más pesada del plan con lo que mueve ahora", () => {
    const avisos = (...kilos: number[]) =>
      avisosDeKilos(con(...kilos), nombres, new Map([[PRESS, reciente]]))
    expect(avisos(85, 50)).toEqual([])
    expect(avisos(60)).toEqual([expect.stringContaining("60 kg es mucho menos que su mejor marca")])
    expect(avisos(900)).toEqual([expect.stringContaining("87,5 kg × 6 (2026-12-28")])
  })

  it("sin marcas solo avisa de lo imposible", () => {
    expect(avisosDeKilos(con(180, null), nombres)).toEqual([])
    expect(avisosDeKilos(con(900, 900), nombres)).toEqual([
      "Press de banca con barra: 900 kg no parece posible. Confírmalo antes de seguir.",
    ])
  })
})
