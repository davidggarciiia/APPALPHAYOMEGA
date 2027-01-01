import type { Anterior, EjercicioPrescrito } from "@alpha-omega/shared"

import {
  ajusteEntreSeries,
  pistaDeCalibracion,
  propuestaDeHoy,
  propuestaParaLaProxima,
  saltoDeCarga,
} from "./propuesta-carga"

const CATALOGO = "00000000-0000-4000-8000-000000000100"
const HOY = "2027-01-08"

function ejercicio(cambios: Partial<EjercicioPrescrito> = {}, series = 3): EjercicioPrescrito {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    ejercicioId: CATALOGO,
    nombre: "Press banca con barra",
    indicaciones: null,
    tipoCarga: "conCargaExterna",
    rir: { min: 2, max: 3 },
    series: Array.from({ length: series }, (_, i) => ({
      id: `00000000-0000-4000-8000-00000000001${i}`,
      tipoMedicion: "repeticiones" as const,
      pesoKg: null,
      repeticiones: 8,
      repeticionesMax: 10,
    })),
    ...cambios,
  }
}

/** [kilos, repeticiones, RIR] por serie. */
type Marca = [number | null, number, (number | null)?]
function anterior(series: Marca[], fecha = "2027-01-01T18:00:00.000Z"): Anterior {
  const valores = series.map(([pesoKg, repeticiones, rir = null]) => ({
    tipoMedicion: "repeticiones" as const,
    pesoKg,
    repeticiones,
    rir,
  }))
  return {
    ejercicioId: CATALOGO,
    fecha,
    valores: valores[0]!,
    series: valores.map((v, i) => ({ numero: i + 1, valores: v })),
  }
}
const hoy = (
  series: Marca[],
  cambios: Partial<EjercicioPrescrito> = {},
  ajustes?: Parameters<typeof propuestaDeHoy>[3],
) => propuestaDeHoy(ejercicio(cambios), anterior(series), HOY, ajustes)

describe("Propuesta de carga para hoy", () => {
  it("sube el salto más pequeño cuando todas las series llegan al tope con su reserva", () => {
    expect(
      hoy([
        [60, 10, 3],
        [60, 10, 2],
        [60, 10, 2],
      ]),
    ).toEqual({
      tipo: "sube",
      titulo: "Hoy, 62,5 kg",
      motivo: "La última vez hiciste 10, 10 y 10 con 60 kg y te quedaban 2.",
      pesoKg: 62.5,
      desdeKg: 60,
    })
  })

  it.each<[string, Marca[], string]>([
    [
      "falta una serie por llegar al tope",
      [
        [60, 10, 2],
        [60, 9, 2],
        [60, 8, 2],
      ],
      "Cuando hagas 10",
    ],
    [
      "se quedó una serie sin hacer",
      [
        [60, 10, 2],
        [60, 10, 2],
      ],
      "Cuando hagas 10",
    ],
    [
      "acabó más justo de lo pautado",
      [
        [60, 10, 2],
        [60, 10, 1],
        [60, 10, 0],
      ],
      "muy justo",
    ],
    [
      "no apuntó el RIR",
      [
        [60, 10, 2],
        [60, 10],
        [60, 10, 2],
      ],
      "faltó apuntar el RIR",
    ],
  ])("repite peso si %s", (_, series, motivo) => {
    const propuesta = hoy(series)
    expect(propuesta).toMatchObject({ tipo: "igual", titulo: "Mismo peso: 60 kg", pesoKg: 60 })
    expect(propuesta!.motivo).toContain(motivo)
  })

  it("baja cuando la mitad de las series no llega al mínimo, en proporción a lo que faltó en la primera", () => {
    expect(
      hoy([
        [60, 8, 0],
        [60, 6, 0],
        [60, 5, 0],
      ]),
    ).toMatchObject({
      tipo: "baja",
      pesoKg: 57.5,
      desdeKg: 60,
    })
  })

  it("no baja de un peso con el que ese mismo día sí llegó", () => {
    expect(
      hoy(
        [
          [60, 10, 2],
          [60, 10, 2],
          [65, 6, 0],
        ],
        { calibrar: true },
      ),
    ).toMatchObject({
      tipo: "baja",
      pesoKg: 60,
      desdeKg: 65,
    })
  })

  it("un ejercicio por calibrar también progresa en cuanto hay una marca", () => {
    expect(
      hoy(
        [
          [30, 10, 5],
          [40, 10, 4],
          [45, 10, 3],
        ],
        { calibrar: true },
      ),
    ).toMatchObject({
      tipo: "sube",
      pesoKg: 47.5,
      desdeKg: 45,
    })
  })

  it("si fue subiendo porque le sobraba, propone el último peso desde la primera serie", () => {
    // Remo en T y remo en polea del primer entreno real en el gimnasio.
    expect(
      hoy([
        [40, 12, 3],
        [42.5, 10, 3],
        [42.5, 10, 1],
      ]),
    ).toMatchObject({
      tipo: "igual",
      titulo: "Hoy, 42,5 kg en todas",
      motivo: "La última vez hiciste 10 y 10 con ese peso, y con menos te sobraba.",
      pesoKg: 42.5,
    })
    expect(
      hoy([
        [60, 24, 5],
        [80, 9, 2],
      ]),
    ).toMatchObject({ titulo: "Hoy, 80 kg en todas", pesoKg: 80 })
  })

  it("respeta los pesos distintos que no sobraban, sin contradecirse al explicarlo", () => {
    const bajando = hoy([
      [42.5, 10, 2],
      [42.5, 10, 2],
      [40, 10, 2],
    ])
    expect(bajando).toMatchObject({ tipo: "igual", titulo: "Mismos pesos", pesoKg: null })
    expect(bajando!.motivo).toBe(
      "La última vez hiciste 10 y 10. Cuando hagas 10 con 42,5 kg en todas las series, toca subir.",
    )
    expect(
      hoy([
        [40, 10, 2],
        [42.5, 9, 2],
        [42.5, 8, 2],
      ]),
    ).toMatchObject({ titulo: "Mismos pesos", pesoKg: null })
  })

  it("sube más de un paso si sobró mucho, sin pasar del 10 %", () => {
    expect(
      hoy([
        [60, 10, 5],
        [60, 10, 5],
        [60, 10, 5],
      ]),
    ).toMatchObject({ pesoKg: 62.5 })
    expect(
      hoy([
        [60, 15, 5],
        [60, 15, 5],
        [60, 15, 5],
      ]),
    ).toMatchObject({ pesoKg: 65 })
  })

  it.each<[string, number, number]>([
    ["Press banca con barra", 60, 2.5],
    ["Sentadilla con barra", 80, 5],
    ["Sentadilla con barra", 40, 2.5],
    ["Curl con mancuernas", 8, 1],
    ["Press con mancuernas", 22, 2],
    ["Remo en polea", 45, 2.5],
    ["Prensa de piernas en máquina", 120, 5],
    ["Swing con kettlebell", 16, 4],
  ])("%s con %s kg salta lo que permite el material", (nombre, peso, salto) => {
    expect(saltoDeCarga({ nombre }, peso)).toBe(salto)
  })

  it("solo exige el RIR donde el entrenador lo pide", () => {
    const sinRir: Marca[] = [
      [60, 10],
      [60, 10],
      [60, 10],
    ]
    const alFinal: Marca[] = [
      [60, 10],
      [60, 10],
      [60, 10, 2],
    ]
    expect(hoy(sinRir, { modoRir: "desactivado" })).toMatchObject({ tipo: "sube", pesoKg: 62.5 })
    expect(hoy(sinRir, { modoRir: "alFinalizarEjercicio" })).toMatchObject({ tipo: "igual" })
    expect(hoy(alFinal, { modoRir: "alFinalizarEjercicio" })).toMatchObject({
      tipo: "sube",
      pesoKg: 62.5,
    })
  })

  it("el salto que fija el entrenador manda sobre el calculado", () => {
    expect(
      hoy(
        [
          [60, 15, 5],
          [60, 15, 5],
          [60, 15, 5],
        ],
        { subidaKg: 1.25 },
      ),
    ).toMatchObject({
      pesoKg: 61.25,
    })
  })

  it("con un salto mayor del 10 % pide antes dos repeticiones más", () => {
    const mancuernas = { nombre: "Elevaciones laterales con mancuernas" }
    const justo = hoy(
      [
        [6, 10, 2],
        [6, 10, 2],
        [6, 10, 2],
      ],
      mancuernas,
    )
    expect(justo).toMatchObject({ tipo: "igual", pesoKg: 6 })
    expect(justo!.motivo).toBe("El siguiente peso es 7 kg, un salto grande. Haz antes 12 en todas.")
    expect(
      hoy(
        [
          [6, 12, 2],
          [6, 12, 2],
          [6, 12, 2],
        ],
        mancuernas,
      ),
    ).toMatchObject({
      tipo: "sube",
      pesoKg: 7,
    })
  })

  it("sin carga propone repeticiones, nunca kilos", () => {
    const sin = { nombre: "Flexiones", tipoCarga: "sinCarga" as const }
    expect(
      hoy(
        [
          [null, 10, 3],
          [null, 10, 2],
          [null, 10, 2],
        ],
        sin,
      ),
    ).toMatchObject({
      tipo: "sube",
      titulo: "Hoy, 11 repeticiones",
      pesoKg: null,
    })
    expect(
      hoy(
        [
          [null, 9, 3],
          [null, 8, 2],
          [null, 8, 2],
        ],
        sin,
      ),
    ).toMatchObject({
      tipo: "igual",
      titulo: "Busca una repetición más",
      pesoKg: null,
    })
  })

  it("en descarga no sube y con porcentaje de fase no opina", () => {
    const tope: Marca[] = [
      [60, 10, 4],
      [60, 10, 4],
      [60, 10, 4],
    ]
    expect(hoy(tope, {}, { factorSeries: 0.5 })).toMatchObject({
      tipo: "igual",
      pesoKg: 60,
      motivo: "Semana de descarga: menos series y sin apurar.",
    })
    expect(hoy(tope, {}, { factorCarga: 0.9 })).toBeNull()
  })

  it("tras cuatro semanas sin hacerlo repite el peso", () => {
    const previa = anterior(
      [
        [60, 10, 3],
        [60, 10, 3],
        [60, 10, 3],
      ],
      "2026-12-08T18:00:00.000Z",
    )
    expect(propuestaDeHoy(ejercicio(), previa, HOY)).toMatchObject({
      tipo: "igual",
      motivo: "Llevas 4 semanas sin hacerlo. Retómalo con el mismo peso.",
    })
  })

  it("respeta los kilos que ha fijado el entrenador para hoy", () => {
    const con = (pesoKg: number) => ({
      series: ejercicio().series.map((s) => ({ ...s, pesoKg })),
    })
    const tope: Marca[] = [
      [60, 10, 3],
      [60, 10, 3],
      [60, 10, 3],
    ]
    expect(hoy(tope, con(60))).toMatchObject({ tipo: "sube", pesoKg: 62.5 })
    expect(hoy(tope, con(62.5))).toBeNull()
    expect(
      hoy(
        [
          [60, 9, 3],
          [60, 9, 3],
          [60, 9, 3],
        ],
        con(65),
      ),
    ).toBeNull()
    expect(
      hoy(
        [
          [60, 6, 0],
          [60, 6, 0],
          [60, 6, 0],
        ],
        con(50),
      ),
    ).toBeNull()
  })

  it.each<[string, Partial<EjercicioPrescrito>]>([
    ["calentamiento", { seccion: "calentamiento" }],
    [
      "series por tiempo",
      {
        series: [
          {
            id: "00000000-0000-4000-8000-000000000010",
            tipoMedicion: "tiempo",
            pesoKg: null,
            segundos: 30,
          },
        ],
      },
    ],
  ])("no opina sobre %s", (_, cambios) => {
    expect(
      hoy(
        [
          [60, 10, 3],
          [60, 10, 3],
          [60, 10, 3],
        ],
        cambios,
      ),
    ).toBeNull()
  })

  it("no usa la marca de otro ejercicio ni inventa sin historial", () => {
    expect(propuestaDeHoy(ejercicio(), undefined, HOY)).toBeNull()
    expect(
      propuestaDeHoy(
        ejercicio(),
        { ...anterior([[60, 10, 3]]), ejercicioId: "00000000-0000-4000-8000-000000000999" },
        HOY,
      ),
    ).toBeNull()
  })
})

describe("Durante el ejercicio", () => {
  const registros = (e: EjercicioPrescrito, series: Marca[]) =>
    new Map(
      e.series.map((s, i) => {
        const m = series[i]
        return [
          s.id,
          {
            serieId: s.id,
            hecha: !!m,
            peso: m?.[0] == null ? "" : String(m[0]).replace(".", ","),
            valor: m ? String(m[1]) : "",
            rir: m?.[2] ?? null,
          },
        ]
      }),
    )

  it("avisa si la serie anterior se alejó dos repeticiones o más de lo previsto", () => {
    const e = ejercicio()
    expect(ajusteEntreSeries(e, registros(e, [[40, 10, 5]]), 2)).toMatchObject({
      tipo: "sube",
      pesoKg: 42.5,
      desdeKg: 40,
      motivo: "En la serie 1 hiciste 10 con RIR 5+: te sobraba peso.",
    })
    expect(ajusteEntreSeries(e, registros(e, [[40, 8, 0]]), 2)).toMatchObject({
      tipo: "baja",
      pesoKg: 37.5,
    })
  })

  it("si sobró mucho dentro del rango pide repeticiones antes que kilos", () => {
    const e = ejercicio()
    expect(ajusteEntreSeries(e, registros(e, [[40, 8, 5]]), 2)).toMatchObject({
      tipo: "igual",
      titulo: "Mismo peso, busca 10",
      pesoKg: 40,
    })
  })

  it.each<[string, Marca[]]>([
    ["va en su punto", [[40, 9, 2]]],
    ["se aleja solo una repetición", [[40, 8, 1]]],
    ["no hay RIR", [[40, 10]]],
    ["no hay serie previa", []],
  ])("calla si %s", (_, series) => {
    const e = ejercicio()
    expect(ajusteEntreSeries(e, registros(e, series), 2)).toBeNull()
  })

  it("al terminar dice qué tocará la próxima vez", () => {
    const e = ejercicio()
    const hechas = registros(e, [
      [40, 10, 2],
      [40, 10, 2],
      [40, 10, 2],
    ])
    expect(propuestaParaLaProxima(e, hechas)).toMatchObject({
      tipo: "sube",
      titulo: "La próxima vez, 42,5 kg",
      motivo: "Hoy has hecho 10, 10 y 10 con 40 kg y te quedaban 2.",
    })
    expect(propuestaParaLaProxima(e, hechas, { factorSeries: 0.5 })).toBeNull()
  })

  it("explica cómo encontrar el primer peso", () => {
    expect(pistaDeCalibracion(ejercicio())).toBe(
      "Elige un peso con el que podrías hacer unas 12 repeticiones y para en 10.",
    )
    expect(pistaDeCalibracion(ejercicio({ tipoCarga: "sinCarga" }))).toBeNull()
  })
})
