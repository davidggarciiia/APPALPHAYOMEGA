import type { SesionEnRutina } from "@alpha-omega/shared"
import { copiarSesion, diaParaCopia, nombreDeCopia, resumenRutina } from "./reutilizar-rutina"

const origen: SesionEnRutina = {
  id: "sesion",
  nombre: "Fuerza",
  diaSemana: 5,
  partes: { fuerza: "30" },
  circuito: { vueltas: 2 },
  ejercicios: [
    {
      id: "prescrito",
      ejercicioId: "catalogo",
      indicaciones: null,
      rir: { min: 1, max: 2 },
      alternativas: ["Remo"],
      series: [
        { id: "s1", tipoMedicion: "repeticiones", repeticiones: 8, pesoKg: 10 },
        { id: "s2", tipoMedicion: "distancia", metros: 40, pesoKg: null },
      ],
    },
  ],
}

it("renueva solo los ids de la pauta sin compartir arrays, cargas ni configuración", () => {
  let n = 0
  const copia = copiarSesion(origen, () => String(++n))
  const e = copia.ejercicios[0]!
  expect(new Set([copia.id, e.id, ...e.series.map((s) => s.id)])).toEqual(
    new Set(["1", "2", "3", "4"]),
  )
  expect(e.ejercicioId).toBe("catalogo")
  expect(e.series[1]).toMatchObject({ tipoMedicion: "distancia", metros: 40 })
  copia.partes!.fuerza = "15"
  copia.circuito!.vueltas = 4
  e.alternativas!.push("Prensa")
  e.rir!.max = 4
  expect(origen.partes!.fuerza).toBe("30")
  expect(origen.circuito!.vueltas).toBe(2)
  expect(origen.ejercicios[0]!.alternativas).toEqual(["Remo"])
  expect(origen.ejercicios[0]!.rir!.max).toBe(2)
})

it("usa el siguiente día libre y, si ya están todos, el siguiente menos ocupado", () => {
  const dias = (...numeros: number[]) => numeros.map((diaSemana) => ({ diaSemana }))
  expect(diaParaCopia(dias(5, 6, 7, 1), 5)).toBe(2)
  expect(diaParaCopia(dias(1, 2, 2, 3, 4, 5, 6, 7), 1)).toBe(3)
  expect(nombreDeCopia("x".repeat(120))).toHaveLength(120)
  expect(nombreDeCopia(" ")).toBe("")
})

it("cuenta series reales y sesiones distintas aunque compartan día o ejercicio", () => {
  expect(resumenRutina({ sesiones: [origen, { ...origen, id: "otra" }] })).toEqual({
    sesiones: 2,
    ejercicios: 2,
    series: 4,
    porDia: [0, 0, 0, 0, 2, 0, 0],
  })
})
