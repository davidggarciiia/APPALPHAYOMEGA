import { describe, expect, it } from "@jest/globals"
import { PrescripcionSchema, type Prescripcion, type SeriePrescrita } from "@alpha-omega/shared"

import {
  desdePrescripcion,
  type EdicionRegistro,
  type EjercicioConDistancia,
  type PrescripcionConDistancia,
} from "../registro-modelo"
import {
  detalleDeCircuito,
  duracionLegible,
  objetivoDeSerie,
  porSecciones,
  proximaVez,
  reloj,
  resumenPrescrito,
  segundosDeDescanso,
  serieEnCurso,
  ejercicioEnCurso,
  ejercicioParaRirFinal,
  estadoDeEjercicio,
  seriesDeTrabajo,
  tituloDeSeccion,
} from "./modelo"

const u = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const prescripcion: Prescripcion = PrescripcionSchema.parse({
  nombre: "Empuje",
  ejercicios: [
    {
      id: u(1),
      ejercicioId: u(101),
      nombre: "Band pull-apart",
      indicaciones: null,
      seccion: "calentamiento",
      dosis: "2×12",
      series: [{ id: u(11), tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 12 }],
    },
    {
      id: u(2),
      ejercicioId: u(102),
      nombre: "Press banca con barra",
      indicaciones: null,
      seccion: "principal",
      rir: { min: 3, max: 3 },
      descanso: "2–3 min",
      subidaKg: 2.5,
      series: [
        { id: u(21), tipoMedicion: "repeticiones", pesoKg: 67.5, repeticiones: 6 },
        { id: u(22), tipoMedicion: "repeticiones", pesoKg: 67.5, repeticiones: 6 },
      ],
    },
    {
      id: u(3),
      ejercicioId: u(103),
      nombre: "Press inclinado con mancuernas",
      indicaciones: null,
      rir: { min: 2, max: 3 },
      descanso: "2 min",
      series: [
        {
          id: u(31),
          tipoMedicion: "repeticiones",
          pesoKg: 26,
          repeticiones: 8,
          repeticionesMax: 10,
        },
      ],
    },
    {
      id: u(4),
      ejercicioId: u(104),
      nombre: "Press de hombro en máquina",
      indicaciones: null,
      calibrar: true,
      series: [{ id: u(41), tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 12 }],
    },
  ],
})

function edicion(
  cambios: Record<string, Partial<EdicionRegistro["series"][number]>>,
): EdicionRegistro {
  const base = desdePrescripcion(prescripcion)
  return {
    ...base,
    series: base.series.map((s) => ({ ...s, ...(cambios[s.serieId] ?? {}) })),
  }
}

describe("Lógica de la sesión en curso", () => {
  it("mantiene el ejercicio terminado a la vista hasta responder o saltar el RIR final", () => {
    const conRirFinal = PrescripcionSchema.parse({
      ...prescripcion,
      ejercicios: prescripcion.ejercicios.map((ejercicio) =>
        ejercicio.id === u(2) ? { ...ejercicio, modoRir: "alFinalizarEjercicio" } : ejercicio,
      ),
    })
    const anterior = desdePrescripcion(conRirFinal)
    const primera = {
      ...anterior,
      series: anterior.series.map((serie) =>
        serie.serieId === u(21) ? { ...serie, hecha: true, valor: "6", peso: "67,5" } : serie,
      ),
    }
    expect(ejercicioParaRirFinal(conRirFinal, primera, u(21))).toBeNull()
    const resuelto = {
      ...primera,
      series: primera.series.map((serie) =>
        serie.serieId === u(22) ? { ...serie, hecha: true, valor: "6", peso: "67,5" } : serie,
      ),
    }
    expect(ejercicioParaRirFinal(conRirFinal, resuelto, u(22))).toBe(u(2))
  })
  it("interpreta los descansos sin unidad menores de diez como minutos", () => {
    expect(segundosDeDescanso("2")).toBe(120)
    expect(segundosDeDescanso("9")).toBe(540)
    expect(segundosDeDescanso("1,5")).toBe(90)
    expect(segundosDeDescanso("10")).toBe(10)
    expect(segundosDeDescanso("90")).toBe(90)
  })

  it("respeta los segundos explícitos aunque el descanso sea menor de diez", () => {
    expect(segundosDeDescanso("2 s")).toBe(2)
    expect(segundosDeDescanso("2 segundos")).toBe(2)
    expect(segundosDeDescanso("10 min")).toBe(600)
  })

  it("lee el descanso del texto del entrenador", () => {
    expect(segundosDeDescanso("2–3 min")).toBe(120)
    expect(segundosDeDescanso("90–120 s")).toBe(90)
    expect(segundosDeDescanso("1:30")).toBe(90)
    expect(segundosDeDescanso("1,5 min")).toBe(90)
    expect(segundosDeDescanso(undefined)).toBeNull()
    expect(segundosDeDescanso("cuando puedas")).toBeNull()
  })

  it.each([
    ["1 min 30 s", 90],
    ["2'15''", 135],
    ["1 minuto y 5 segundos", 65],
    ["2′", 120],
    ["45″", 45],
    ["45''", 45],
    ["1:75", null],
    ["-15 s", null],
    ["0", null],
    ["3 vueltas", null],
    ["9".repeat(26) + " min", null],
  ] as const)(
    "descanso del entrenador «%s» sin truncar ni crear fechas inválidas",
    (texto, esperado) => {
      expect(segundosDeDescanso(texto)).toBe(esperado)
    },
  )

  it("pinta el cronómetro y la duración", () => {
    expect(reloj(2052)).toBe("34:12")
    expect(reloj(3725)).toBe("1:02:05")
    expect(duracionLegible("2026-09-24T10:00:00.000Z", new Date("2026-09-24T11:38:00.000Z"))).toBe(
      "1 h 38 min",
    )
    expect(duracionLegible("2026-09-24T10:00:00.000Z", new Date("2026-09-24T10:45:00.000Z"))).toBe(
      "45 min",
    )
  })

  it("resume cada ejercicio como en el diseño", () => {
    expect(resumenPrescrito(prescripcion.ejercicios[1]!)).toBe("2 × 6 · RIR 3 · 2–3 min")
    expect(resumenPrescrito(prescripcion.ejercicios[2]!)).toBe("1 × 8–10 · RIR 2–3 · 2 min")
  })

  it("agrupa por partes y cuenta solo las series de trabajo", () => {
    expect(porSecciones(prescripcion).map((s) => [s.seccion, s.ejercicios.length])).toEqual([
      ["calentamiento", 1],
      ["principal", 3],
    ])
    expect(seriesDeTrabajo(prescripcion)).toEqual([u(21), u(22), u(31), u(41)])
  })

  it("el progreso cuenta la parte principal; el circuito sigue marcando la serie en curso", () => {
    const conCircuito = PrescripcionSchema.parse({
      ...prescripcion,
      circuito: { vueltas: 2 },
      ejercicios: [
        ...prescripcion.ejercicios,
        {
          id: u(5),
          ejercicioId: u(105),
          nombre: "Tijeras",
          indicaciones: null,
          seccion: "circuito",
          series: [{ id: u(51), tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 20 }],
        },
      ],
    })
    expect(seriesDeTrabajo(conCircuito)).toEqual([u(21), u(22), u(31), u(41)])
    const todoPrincipal = Object.fromEntries(
      [u(21), u(22), u(31), u(41)].map((id) => [id, { hecha: true }]),
    )
    expect(serieEnCurso(conCircuito, edicion({ ...todoPrincipal, [u(11)]: { hecha: true } }))).toBe(
      u(51),
    )
  })

  it("guía por calentamiento y trabajo, y salta las series omitidas", () => {
    expect(serieEnCurso(prescripcion, edicion({}))).toBe(u(11))
    expect(ejercicioEnCurso(prescripcion, edicion({}))?.id).toBe(u(1))
    const registro = edicion({ [u(11)]: { hecha: true }, [u(21)]: { omitida: true } })
    expect(serieEnCurso(prescripcion, registro)).toBe(u(22))
    expect(ejercicioEnCurso(prescripcion, registro)?.id).toBe(u(2))
    expect(estadoDeEjercicio(prescripcion.ejercicios[1]!, registro)).toBe("enCurso")
    expect(estadoDeEjercicio(prescripcion.ejercicios[0]!, registro)).toBe("hecho")
  })

  it("«La próxima vez» sube, mantiene, toma referencia o deja en revisión", () => {
    const hecho = (peso: string, valor: string, rir: number) => ({ hecha: true, peso, valor, rir })
    const resultado = proximaVez(
      prescripcion,
      edicion({
        [u(21)]: hecho("67,5", "6", 3),
        [u(22)]: hecho("67,5", "6", 3),
        [u(31)]: hecho("26", "10", 2),
        [u(41)]: hecho("45", "12", 2),
      }),
      new Set([u(3)]),
    )
    expect(resultado.map((r) => [r.nombre, r.texto, r.tipo])).toEqual([
      ["Press banca con barra", "Sube a 70 kg", "sube"],
      ["Press inclinado con mancuernas", "En revisión", "revision"],
      // Por calibrar, pero ya hay marca: la misma propuesta que verá el cliente.
      ["Press de hombro en máquina", "Sube a 47,5 kg", "sube"],
    ])
  })

  it("con RIR 1 o sin llegar al tope no se sube", () => {
    const resultado = proximaVez(
      prescripcion,
      edicion({
        [u(21)]: { hecha: true, peso: "67,5", valor: "6", rir: 1 },
        [u(22)]: { hecha: true, peso: "67,5", valor: "6", rir: 3 },
        [u(31)]: { hecha: true, peso: "26", valor: "9", rir: 2 },
      }),
      new Set(),
    )
    expect(resultado.map((r) => r.texto)).toEqual(["67,5 kg, igual", "26 kg, igual"])
  })

  it.each<{ serie: SeriePrescrita; valor: string }>([
    {
      serie: { id: u(81), tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 },
      valor: "8",
    },
    { serie: { id: u(81), tipoMedicion: "tiempo", pesoKg: null, segundos: 20 }, valor: "20" },
    { serie: { id: u(81), tipoMedicion: "distancia", pesoKg: null, metros: 20 }, valor: "20" },
  ])(
    "revisa la pauta sin recomendar kilos en una serie sin carga de $serie.tipoMedicion",
    ({ serie, valor }) => {
      const ejercicio: EjercicioConDistancia = {
        id: u(80),
        ejercicioId: u(180),
        nombre: "Ejercicio sin carga",
        indicaciones: null,
        tipoCarga: "sinCarga",
        series: [serie],
      }
      const pauta: PrescripcionConDistancia = { nombre: "Sesión", ejercicios: [ejercicio] }
      const registro = desdePrescripcion(pauta)
      registro.series[0] = { ...registro.series[0]!, hecha: true, valor }

      expect(proximaVez(pauta, registro, new Set())).toEqual([
        {
          ejercicioId: ejercicio.id,
          nombre: ejercicio.nombre,
          texto: "Revisar pauta",
          tipo: "revision",
        },
      ])
      expect(proximaVez(pauta, registro, new Set([ejercicio.id]))[0]).toMatchObject({
        texto: "En revisión",
        tipo: "revision",
      })
      expect(
        proximaVez(
          pauta,
          { ...registro, series: [{ ...registro.series[0]!, valor: "1" }] },
          new Set(),
        )[0],
      ).toMatchObject({ texto: "Igual", tipo: "igual" })

      const conCarga: PrescripcionConDistancia = {
        ...pauta,
        ejercicios: [
          {
            ...ejercicio,
            tipoCarga: "conCargaExterna",
            subidaKg: 2.5,
            series: [{ ...serie, pesoKg: 20 }],
          },
        ],
      }
      expect(
        proximaVez(
          conCarga,
          { ...registro, series: [{ ...registro.series[0]!, peso: "20", rir: 2 }] },
          new Set(),
        )[0],
      ).toMatchObject({ texto: "Sube a 22,5 kg", tipo: "sube" })
    },
  )
})

describe("Distancia en metros (D01, aún sin publicar)", () => {
  const transporte: EjercicioConDistancia = {
    id: u(6),
    ejercicioId: u(106),
    nombre: "Paseo del granjero",
    indicaciones: null,
    tipoCarga: "conCargaExterna",
    rir: { min: 2, max: 3 },
    descanso: "90 s",
    subidaKg: 2,
    series: [
      { id: u(61), tipoMedicion: "distancia", pesoKg: 32, metros: 20 },
      { id: u(62), tipoMedicion: "distancia", pesoKg: 32, metros: 20 },
    ],
  }
  const conTransporte: PrescripcionConDistancia = {
    ...prescripcion,
    ejercicios: [...prescripcion.ejercicios, transporte],
  }
  function conMetros(
    cambios: Record<string, Partial<EdicionRegistro["series"][number]>>,
  ): EdicionRegistro {
    const base = desdePrescripcion(conTransporte)
    return {
      ...base,
      series: base.series.map((s) => ({ ...s, ...(cambios[s.serieId] ?? {}) })),
    }
  }

  it("pauta los metros como metros, sin rango ni repeticiones, con el descanso escrito", () => {
    expect(objetivoDeSerie(transporte.series[0]!)).toBe("20 m")
    expect(resumenPrescrito(transporte)).toBe("2 × 20 m · RIR 2–3 · 90 s")
    // El descanso sale del texto del entrenador, nunca de los metros.
    expect(segundosDeDescanso(transporte.descanso)).toBe(90)
    // Las series anteriores se leen igual.
    expect(objetivoDeSerie(prescripcion.ejercicios[2]!.series[0]!)).toBe("8–10")
    expect(objetivoDeSerie({ id: u(71), tipoMedicion: "tiempo", pesoKg: null, segundos: 45 })).toBe(
      "45 s",
    )
  })

  it("«La próxima vez» compara los metros con los metros pautados, nunca con repeticiones", () => {
    const hecho = (valor: string, rir: number) => ({ hecha: true, peso: "32", valor, rir })
    const deTransporte = (edicion: EdicionRegistro) =>
      proximaVez(conTransporte, edicion, new Set()).find((p) => p.ejercicioId === u(6))
    expect(
      deTransporte(conMetros({ [u(61)]: hecho("20", 3), [u(62)]: hecho("20", 2) })),
    ).toMatchObject({ texto: "Sube a 34 kg", tipo: "sube" })
    expect(
      deTransporte(conMetros({ [u(61)]: hecho("20", 3), [u(62)]: hecho("15", 3) })),
    ).toMatchObject({ texto: "32 kg, igual", tipo: "igual" })
  })
})

describe("Título y detalle del circuito", () => {
  it("usa el nombre del entrenador para el circuito y el de siempre para el resto", () => {
    const circuito = { nombre: "Core", vueltas: 3, descanso: "1 min" }
    expect(tituloDeSeccion("circuito", circuito)).toBe("Core")
    expect(tituloDeSeccion("circuito", { vueltas: 2 })).toBe("Circuito")
    expect(tituloDeSeccion("circuito", undefined)).toBe("Circuito")
    expect(tituloDeSeccion("calentamiento", circuito)).toBe("Calentamiento")
    expect(tituloDeSeccion("final", circuito)).toBe("Final")
  })

  it("resume las vueltas y el descanso, y calla si no hay circuito", () => {
    expect(detalleDeCircuito({ nombre: "Core", vueltas: 3, descanso: "1 min" })).toBe(
      "3 vueltas · descanso 1 min",
    )
    expect(detalleDeCircuito({ vueltas: 1 })).toBe("1 vuelta")
    expect(detalleDeCircuito(undefined)).toBeNull()
  })
})
