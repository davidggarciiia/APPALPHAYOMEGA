import type { EjercicioPrescrito, Prescripcion } from "@alpha-omega/shared"

import { aplicarCambios, type CambioListo } from "./ajustes-sesion.js"

const press: EjercicioPrescrito = {
  id: "press",
  ejercicioId: "catalogo-press",
  nombre: "Press banca con barra",
  indicaciones: null,
  tipoCarga: "conCargaExterna",
  nota: "Escápulas atrás",
  rir: { min: 2, max: 2 },
  series: ["a", "b", "c", "d"].map((id) => ({
    id,
    tipoMedicion: "repeticiones" as const,
    pesoKg: 60,
    repeticiones: 8,
  })),
}
const descarga: Prescripcion["fase"] = {
  nombre: "Descarga",
  ajustes: { factorCarga: 0.9, factorSeries: 0.5, rirAccesorios: { min: 4, max: 4 } },
}
const cambio = (datos: Omit<CambioListo, "ejercicio" | "idPrescrito">): CambioListo => ({
  ejercicio: 1,
  idPrescrito: "press",
  ...datos,
})
const aplicar = (cambios: CambioListo[], fase?: Prescripcion["fase"]) =>
  aplicarCambios({ ejercicios: [press], fase }, cambios, undefined)

describe("Cambios sobre una sesión", () => {
  it("cambia kilos, series y repeticiones y cuenta el antes y el después", () => {
    const { ejercicios, hecho } = aplicar([cambio({ kg: 65, series: 5, reps: "6-8" })])
    expect(ejercicios[0]!.series).toHaveLength(5)
    expect(new Set(ejercicios[0]!.series.map((s) => s.id)).size).toBe(5)
    expect(ejercicios[0]!.series[4]).toMatchObject({ pesoKg: 65, repeticionesMax: 8 })
    expect(hecho).toEqual([
      "Press banca con barra: 4 × 8 · 60 kg · RIR 2 → 5 × 6-8 · 65 kg · RIR 2",
    ])
  })

  it("en la descarga mantiene la proporción y el RIR propios de esa fase", () => {
    const { ejercicios } = aplicar([cambio({ kg: 70, series: 4, rir: 1 })], descarga)
    expect(ejercicios[0]!.series).toHaveLength(2)
    expect(ejercicios[0]!.series[0]!.pesoKg).toBe(63)
    expect(ejercicios[0]!.rir).toEqual({ min: 2, max: 2 })
  })

  it("al sustituir un ejercicio no arrastra sus kilos ni sus notas", () => {
    const { ejercicios } = aplicar([
      cambio({ sustituto: { id: "catalogo-flexiones", nombre: "Flexiones" } }),
    ])
    expect(ejercicios[0]).toMatchObject({
      ejercicioId: "catalogo-flexiones",
      tipoCarga: "sinCarga",
    })
    expect(ejercicios[0]!.nota).toBeUndefined()
    expect(ejercicios[0]!.series.every((s) => s.pesoKg === null)).toBe(true)
  })

  it("avisa de unos kilos que no cuadran con los pautados", () => {
    expect(aplicar([cambio({ kg: 65 })]).avisos).toEqual([])
    expect(aplicar([cambio({ rir: 1 })]).avisos).toEqual([])
    expect(aplicar([cambio({ kg: 900 })]).avisos).toEqual([
      expect.stringContaining("900 kg es mucho más que los 60 kg que tiene pautados"),
    ])
    expect(aplicar([cambio({ sumar_kg: -20 })]).avisos).toEqual([
      expect.stringContaining("40 kg es mucho menos"),
    ])
    const sustituto = { id: "catalogo-gemelos", nombre: "Elevación de gemelos de pie" }
    expect(aplicar([cambio({ sustituto })]).avisos).toEqual([
      expect.stringContaining("queda como peso corporal"),
    ])
    expect(aplicar([cambio({ sustituto, kg: 900 })]).avisos).toEqual([
      expect.stringContaining("no parece posible"),
    ])
  })

  it("quita, y avisa de lo que no se puede hacer", () => {
    expect(aplicar([cambio({ quitar: true })])).toMatchObject({
      ejercicios: [],
      hecho: ["Press banca con barra: se quita"],
    })
    expect(aplicar([cambio({ sumar_kg: -80 })]).problemas).toEqual([
      expect.stringContaining("por debajo de cero"),
    ])
    expect(aplicar([cambio({ kg: 60 })]).hecho).toEqual([])
  })
})
