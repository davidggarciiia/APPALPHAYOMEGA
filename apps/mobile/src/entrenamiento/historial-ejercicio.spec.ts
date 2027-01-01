import { describe, expect, it } from "@jest/globals"
import type { AjustesDeFase, EjercicioPrescrito, ListadoResultados } from "@alpha-omega/shared"
import { historialPorEjercicio } from "./historial-ejercicio"
import { MAX_SESIONES } from "./sesion/progreso-personal"

const remo: EjercicioPrescrito = {
  id: "pauta",
  ejercicioId: "remo",
  nombre: "Remo",
  indicaciones: null,
  series: ["a", "b", "c"].map((id) => ({
    id,
    tipoMedicion: "repeticiones",
    pesoKg: null,
    repeticiones: 10,
  })),
}

function dia(n: number, ajustes?: AjustesDeFase): ListadoResultados["resultados"][number] {
  const fecha = "2026-09-" + String(n).padStart(2, "0")
  const id = "sesion-" + n
  return {
    agenda: {
      id,
      clienteId: "cliente",
      fechaOriginal: "2026-08-31",
      fechaActual: fecha,
      estado: "cerrada",
      revision: 1,
    },
    resultado: {
      sesionId: id,
      enviadoEn: fecha + "T10:00:00.000Z",
      revisionPrescripcion: 2,
      notas: null,
      checkin: { sensacion: 3, molestia: "agujetas" },
      prescripcion: {
        nombre: "Tirón",
        ejercicios: [remo],
        fase: ajustes && { nombre: "Semana", ajustes },
      },
      series: ["c", "a", "b"].map((serieId) => ({
        serieId,
        hecha: true,
        valores: { tipoMedicion: "repeticiones", pesoKg: 20, repeticiones: 11, rir: 0 },
      })),
    },
  }
}

describe("Historial por ejercicio", () => {
  it("ordena por día de agenda, respeta los huecos y descarta la sesión abierta y otra cuenta", () => {
    const parcial = dia(3)
    parcial.resultado.series[2] = { serieId: "b", hecha: false, omitida: true }
    const otra = dia(1)
    otra.agenda.clienteId = "otra"
    const resultados = [dia(4), parcial, otra, dia(2)]
    const historial = historialPorEjercicio({ resultados }, "cliente", "sesion-4")
    const sesiones = historial.get("remo")!
    expect(sesiones.map((s) => s.fecha)).toEqual(["2026-09-02", "2026-09-03"])
    expect(sesiones[1]).toMatchObject({
      prescrito: remo,
      checkin: parcial.resultado.checkin,
      series: [
        { numero: 1, pesoKg: 20, reps: 11, rir: 0 },
        { numero: 3, pesoKg: 20, reps: 11, rir: 0 },
      ],
    })
    expect(resultados[1]).toBe(parcial)
  })

  it("descarta la aparición ambigua sin perder otros ejercicios ni otras sesiones", () => {
    const { resultado } = dia(2)
    resultado.prescripcion.ejercicios.push(
      { ...remo, id: "doble", seccion: "calentamiento" },
      { ...remo, id: "otro", ejercicioId: "jalon", seccion: "principal" },
      { ...remo, id: "final", ejercicioId: "estirar", seccion: "final" },
    )
    const historial = historialPorEjercicio(
      { resultados: [dia(1), { ...dia(2), resultado }] },
      "cliente",
      "abierta",
    )
    expect(historial.get("remo")?.map((s) => s.fecha)).toEqual(["2026-09-01"])
    expect(historial.get("jalon")).toHaveLength(1)
    expect(historial.has("estirar")).toBe(false)
  })

  it("distingue porcentajes y descargas de los factores neutros", () => {
    const resultados = [
      dia(3, { factorCarga: 1.05 }),
      dia(2, { factorSeries: 0.6 }),
      dia(1, { factorCarga: 1, factorSeries: 1 }),
    ]
    expect(
      historialPorEjercicio({ resultados }, "cliente", "abierta")
        .get("remo")
        ?.map((s) => s.especial),
    ).toEqual([false, true, true])
  })

  it("acota cada ejercicio y no convierte segundos en repeticiones", () => {
    const resultados = Array.from({ length: MAX_SESIONES + 2 }, (_, i) => dia(i + 1))
    const tiempo = dia(20)
    tiempo.resultado.series = [
      {
        serieId: "a",
        hecha: true,
        valores: { tipoMedicion: "tiempo", pesoKg: null, segundos: 50 },
      },
    ]
    const sesiones = historialPorEjercicio(
      { resultados: [...resultados, tiempo] },
      "cliente",
      "abierta",
    ).get("remo")!
    expect(sesiones).toHaveLength(MAX_SESIONES)
    expect(sesiones[0]?.fecha).toBe("2026-09-03")
  })
})
