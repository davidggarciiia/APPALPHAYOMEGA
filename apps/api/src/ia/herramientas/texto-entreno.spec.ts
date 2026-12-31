import {
  claveDeNombre,
  fechaConDia,
  hechoEnTexto,
  leerDia,
  leerRango,
  parecido,
  pautaEnTexto,
  plegar,
} from "./texto-entreno.js"

describe("Texto de los entrenos", () => {
  it("entiende los días como los escribe una persona", () => {
    expect(["lunes", "Miércoles", "mie", "SABADO", 7, "3"].map(leerDia)).toEqual([1, 3, 3, 6, 7, 3])
    expect(["ma", "hoy", 0, 8, "", 1.5].map(leerDia)).toEqual(Array(6).fill(null))
  })

  it("lee repeticiones sueltas y rangos, y rechaza lo dudoso", () => {
    expect(leerRango(8)).toEqual({ min: 8, max: 8 })
    for (const texto of ["8-10", "8 – 10", "8 a 10"])
      expect(leerRango(texto)).toEqual({ min: 8, max: 10 })
    for (const texto of ["10-8", "8-10-12", "al fallo", "", "8,5", -3])
      expect(leerRango(texto)).toBeNull()
  })

  it("compara nombres sin tildes, conectores ni orden, pero no confunde variantes", () => {
    expect(plegar("  Prénsa  de PIÑA ")).toBe("prensa de piña")
    expect(claveDeNombre("Press banca con barra")).toBe(claveDeNombre("press de banca con barra"))
    expect(claveDeNombre("Press banca con barra")).not.toBe(
      claveDeNombre("Press banca con mancuernas"),
    )
    expect(parecido("pres banca", "Press banca con barra")).toBeGreaterThan(
      parecido("pres banca", "Curl de bíceps"),
    )
  })

  it("resume la pauta y lo hecho en una línea", () => {
    const serie = { id: "s", tipoMedicion: "repeticiones" as const, repeticiones: 6 }
    expect(
      pautaEnTexto({
        series: [
          { ...serie, repeticionesMax: 8, pesoKg: 62.5 },
          { ...serie, repeticionesMax: 8, pesoKg: 62.5 },
          { id: "t", tipoMedicion: "tiempo", segundos: 30, pesoKg: null },
        ],
        rir: { min: 1, max: 2 },
        descanso: "2 min",
      }),
    ).toBe("2 × 6-8 · 62,5 kg + 1 × 30 s · RIR 1-2 · descanso 2 min")
    expect(
      hechoEnTexto({ tipoMedicion: "repeticiones", pesoKg: 60, repeticiones: 8, rir: 2 }),
    ).toBe("60 kg × 8 (RIR 2)")
    expect(fechaConDia("2026-12-31")).toBe("jueves 2026-12-31")
  })
})
