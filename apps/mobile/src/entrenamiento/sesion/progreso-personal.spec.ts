import type { Anterior, EjercicioPrescrito } from "@alpha-omega/shared"

import {
  MAX_SESIONES,
  personalParaLaProxima,
  proponerPersonal,
  type EntradaPersonal,
  type SesionDeHistorial,
} from "./progreso-personal"
import { ajusteEntreSeries, propuestaDeHoy, proponerCarga, saltoDeCarga } from "./propuesta-carga"
import type { SerieReal } from "./campos-serie"
import { caidaInicial, capacidadEn, perdidaEn } from "./senales-progreso"

const hoy = "2027-01-29"
type Marca = [number | null, number, (number | null)?]

function ejercicio(min = 8, max = 10, rir = 2, cantidad = 3): EjercicioPrescrito {
  return {
    id: "rutina",
    ejercicioId: "banca",
    nombre: "Press banca con barra",
    indicaciones: null,
    tipoCarga: "conCargaExterna",
    rir: { min: rir, max: rir },
    series: Array.from({ length: cantidad }, (_, i) => ({
      id: String(i),
      tipoMedicion: "repeticiones" as const,
      pesoKg: null,
      repeticiones: min,
      repeticionesMax: max,
    })),
  }
}

function sesion(
  prescrito: EjercicioPrescrito,
  marcas: Marca[],
  fecha = "2027-01-25",
): SesionDeHistorial {
  return {
    fecha,
    prescrito,
    series: marcas.map(([pesoKg, reps, rir = null], i) => ({ numero: i + 1, pesoKg, reps, rir })),
  }
}

const banca = ejercicio()
const uniforme = (reps: number, peso: number | null = 60, rir: number | null = 2, e = banca) =>
  sesion(
    e,
    e.series.map(() => [peso, reps, rir]),
  )
const tope = uniforme(10)
const entrada = (...historial: SesionDeHistorial[]): EntradaPersonal => ({
  ejercicio: historial.at(-1)?.prescrito ?? banca,
  historial,
  hoy,
})
const dos = (s: SesionDeHistorial) => entrada({ ...s, fecha: "2027-01-18" }, s)
const objetivos = (e: EntradaPersonal) => proponerPersonal(e)?.series.map((s) => [s.pesoKg, s.reps])

describe("Tercer entrenamiento tras dos iguales", () => {
  it.each<[string, number, number, number, Marca[], Marca[]]>([
    [
      "Remo en T",
      8,
      10,
      2,
      [
        [40, 12, 3],
        [42.5, 10, 3],
        [42.5, 10, 1],
      ],
      [
        [42.5, 10],
        [42.5, 10],
        [42.5, 9],
      ],
    ],
    [
      "Jalón",
      8,
      12,
      2,
      [
        [75, 11, 2],
        [75, 10, 2],
        [75, 8, 2],
      ],
      [
        [75, 11],
        [75, 10],
        [75, 9],
      ],
    ],
    [
      "Remo unilateral en polea",
      10,
      12,
      2,
      [
        [60, 24, 5],
        [80, 10, 2],
      ],
      [
        [80, 10],
        [80, 10],
      ],
    ],
    [
      "Pájaros en máquina",
      12,
      18,
      2,
      [
        [20, 12, 2],
        [20, 12, 3],
        [20, 10, 2],
      ],
      [
        [20, 12],
        [20, 12],
        [17.5, 12],
      ],
    ],
    [
      "Face pull",
      12,
      15,
      2,
      [
        [20, 12, 4],
        [22.5, 8, 2],
      ],
      [
        [20, 13],
        [20, 12],
      ],
    ],
    [
      "Curl inclinado con mancuernas",
      10,
      15,
      1,
      [
        [12, 12, 3],
        [12, 12, 2],
        [12, 12, 1],
      ],
      [
        [12, 13],
        [12, 12],
        [12, 12],
      ],
    ],
    [
      "Curl martillo con mancuernas",
      10,
      15,
      1,
      [
        [30, 12, 4],
        [30, 12, 2],
      ],
      [
        [30, 13],
        [30, 12],
      ],
    ],
  ])("%s", (nombre, min, max, rir, marcas, esperadas) => {
    const e = dos(sesion({ ...ejercicio(min, max, rir, marcas.length), nombre }, marcas))
    expect(proponerPersonal(e)?.base).toBe("personal")
    expect(objetivos(e)).toEqual(esperadas)
  })
})

describe("Cuándo se puede aprender", () => {
  it("sin datos no inventa una propuesta", () => {
    expect(proponerPersonal(entrada())).toBeNull()
    expect(proponerPersonal(entrada(sesion(banca, [])))).toBeNull()
  })
  it.each([
    tope,
    uniforme(8),
    uniforme(6),
    sesion(banca, [[60, 10, 2]]),
    sesion(banca, [
      [60, 9, 2],
      [60, 8, 2],
      [55, 9, 2],
    ]),
  ])("delega con una sesión (caso %#)", (s) => {
    const general = proponerCarga({ ejercicio: banca, hechas: s.series })!
    expect(proponerPersonal(entrada(s))).toMatchObject({
      base: "general",
      tipo: general.tipo,
      pesoKg: general.pesoKg,
    })
  })
  it.each<SesionDeHistorial>([
    { ...tope, especial: true },
    { ...tope, checkin: { sensacion: 4, molestia: "dolor" } },
    sesion(banca, [[60, 10, 2]]),
    { ...tope, prescrito: ejercicio(4, 6) },
    { ...tope, prescrito: ejercicio(8, 10, 0) },
    { ...tope, prescrito: { ...banca, ejercicioId: "otro" } },
  ])("excluye sesiones que no se pueden comparar (caso %#)", (s) => {
    expect(proponerPersonal(entrada(s, tope))).toMatchObject({ base: "general", tipo: "sube" })
    expect(proponerPersonal(entrada(tope, s, tope))?.base).toBe("personal")
  })
  it("no lee la sesión séptima contando desde el final y no modifica las entradas", () => {
    expect(MAX_SESIONES).toBe(6)
    const historial = Array.from({ length: 60 }, (_, i) => uniforme(i < 54 ? 5 : 9))
    const ultimas = historial.slice(-6)
    const copia = JSON.stringify(ultimas)
    Object.defineProperty(historial, 53, {
      get() {
        throw new Error("Fuera de la ventana")
      },
    })
    const e = { ejercicio: banca, historial: Object.freeze(historial), hoy }
    expect(proponerPersonal(e)).toEqual(proponerPersonal(entrada(...ultimas)))
    expect(proponerPersonal(e)).toEqual(proponerPersonal(e))
    expect(JSON.stringify(ultimas)).toBe(copia)
  })
  it("admite menos series hoy que en la sesión previa", () => {
    expect(
      proponerPersonal({ ...dos(tope), ejercicio: ejercicio(8, 10, 2, 2) })?.series,
    ).toHaveLength(2)
  })
})

describe("Señales por posición", () => {
  const r = { min: 8, max: 15, rirMin: 2, rirMax: 3 }
  it("ajusta medio punto por repetición respecto al extremo más cercano y limita el ajuste", () => {
    const estimar = (a: number | null, b: number | null) =>
      capacidadEn([uniforme(10, 60, a), uniforme(10, 60, b)], 0, 60, r)
    expect(estimar(3, 2)?.valor).toBe(10)
    expect(estimar(0, 0)?.valor).toBe(9)
    expect(estimar(5, 5)?.valor).toBe(11)
    expect(estimar(1, null)?.valor).toBe(9)
    expect(estimar(null, null)?.valor).toBe(10)
    expect(
      capacidadEn([uniforme(10, 60, 5), uniforme(10, 60, 5)], 0, 60, { ...r, rirMax: 2 })?.valor,
    ).toBe(11)
  })
  it("usa la mediana al tener tres registros y nunca convierte entre pesos", () => {
    const historial = [uniforme(24), uniforme(12), uniforme(10), uniforme(6, 80)]
    expect(capacidadEn(historial, 0, 60, r)).toEqual({
      valor: 12,
      muestras: 3,
      contradictoria: false,
    })
    expect(capacidadEn(historial, 0, 80, r)).toBeNull()
  })
  const perdida = (n: number) =>
    sesion(banca, [
      [60, 12, 2],
      [60, 12 - n, 2],
      [55, 8, 2],
    ])
  it("exige acuerdo entre dos pérdidas o en al menos dos tercios de las observaciones", () => {
    const estimar = (...n: number[]) => perdidaEn(n.map(perdida), 1, [r, r])
    expect(estimar(1)).toBeNull()
    expect(estimar(1, 2)).toEqual({ valor: 1.5, muestras: 2 })
    expect(estimar(1, 3)).toBeNull()
    expect(estimar(1, 1, 5)?.valor).toBe(1)
    expect(estimar(0, 2, 5)).toBeNull()
    expect(perdidaEn([perdida(1), perdida(1)], 2, [r, r, r])).toBeNull()
    expect(perdidaEn([perdida(1), perdida(1)], 1, [r, { ...r, min: 10 }])).toBeNull()
  })
  it("completa una posición sin datos suficientes con la pérdida aprendida", () => {
    const e = ejercicio(8, 15, 2, 2)
    const antes = sesion(e, [
      [60, 13, 2],
      [60, 11, 2],
    ])
    const reciente = sesion(e, [
      [65, 12, 2],
      [60, 11, 2],
    ])
    const actual = sesion(e, [
      [65, 12, 2],
      [65, 9, 2],
    ])
    expect(objetivos(entrada(antes, antes, reciente, actual))).toEqual([
      [65, 12],
      [65, 10],
    ])
  })
  it("solo añade una repetición, donde sobra más de forma repetida", () => {
    const s = sesion(banca, [
      [60, 8, 3],
      [60, 8, 2],
      [60, 8, 2],
    ])
    expect(objetivos(dos(s))).toEqual([
      [60, 9],
      [60, 8],
      [60, 8],
    ])
    expect(objetivos(dos(uniforme(8, 60, null)))).toEqual([
      [60, 8],
      [60, 8],
      [60, 8],
    ])
  })
})

describe("Capacidad de la primera serie", () => {
  const ultimasCortas = (primera: Marca) => sesion(banca, [primera, [60, 7, 2], [60, 6, 2]])
  const pesos = (...sesiones: SesionDeHistorial[]) =>
    proponerPersonal(entrada(...sesiones))!.series.map((s) => s.pesoKg)

  it("filtra medio punto de ruido por encima del mínimo, pero lo tiene en cuenta al llegar a él", () => {
    const r = { min: 8, max: 10, rirMin: 2, rirMax: 2 }
    expect(caidaInicial([uniforme(9, 60, 3), uniforme(9)], 60, r)).toBeNull()
    expect(caidaInicial([uniforme(8, 60, 3), uniforme(8)], 60, r)).toEqual({
      valor: 0.5,
      muestras: 2,
    })
    expect(caidaInicial([uniforme(10, 55), uniforme(8)], 60, r)).toBeNull()
  })
  it("si la primera también cae, aplica la bajada general desde el principio", () => {
    const s = ultimasCortas([60, 8, 2])
    const p = proponerPersonal(entrada(tope, s))!
    expect(p).toMatchObject({ base: "personal", tipo: "baja", pesoKg: 57.5 })
    expect(p.motivo).toMatch(/primera serie.*60 kg/i)
    expect(p.series.map((s) => s.reps)).toEqual([8, 8, 8])
  })
  it("si la primera aguanta, solo aligera las series que cuestan más", () => {
    expect(pesos(tope, ultimasCortas([60, 10, 2]))).toEqual([60, 57.5, 57.5])
    expect(pesos(uniforme(9), ultimasCortas([60, 8, 4]))).toEqual([60, 57.5, 57.5])
  })
  it("considera la reserva y la mediana al mismo peso", () => {
    const s = ultimasCortas([60, 8, 1])
    expect(pesos(uniforme(8, 60, 3), s)).toEqual([57.5, 57.5, 57.5])
    expect(pesos(tope, tope, s, s)).toEqual([57.5, 57.5, 57.5])
    expect(pesos(uniforme(10, 55), s)[0]).toBe(60)
  })
  it("no eleva un peso ya reducido cuando afloja la primera", () => {
    const s = sesion(banca, [
      [60, 8, 1],
      [60, 6, 2],
      [55, 8, 2],
    ])
    expect(pesos(tope, s)).toEqual([57.5, 57.5, 55])
  })
})

describe("Decisiones de carga", () => {
  it("A. Basta un entrenamiento al tope si no contradice el anterior", () => {
    const p = proponerPersonal(entrada(uniforme(8), tope))
    expect(p).toMatchObject({ base: "personal", tipo: "sube", pesoKg: 62.5, desdeKg: 60 })
    expect(p?.series.map((s) => s.reps)).toEqual([8, 8, 8])
    expect(proponerPersonal(entrada(uniforme(6, 55), tope))?.tipo).toBe("sube")
  })
  it("A. Un intento fallido con esos kilos obliga a confirmar incluso si se alternaron pesos", () => {
    const p = proponerPersonal(entrada(uniforme(7), uniforme(8, 55), tope))
    expect(p).toMatchObject({ tipo: "igual", pesoKg: 60 })
    expect(p?.motivo).toMatch(/7.*mínimo/)
    expect(proponerPersonal(entrada(uniforme(7), tope, tope))?.tipo).toBe("sube")
  })
  it("no progresa si las dos últimas capacidades se separan más de tres", () => {
    expect(proponerPersonal(entrada(uniforme(8), uniforme(12)))).toMatchObject({
      tipo: "igual",
      pesoKg: 60,
    })
    expect(proponerPersonal(entrada(uniforme(8), uniforme(11)))?.tipo).toBe("sube")
  })
  it("B. Si falla la primera, baja todo. Si falla la segunda, baja desde ella", () => {
    const primera = sesion(banca, [
      [60, 6, 1],
      [60, 8, 2],
      [60, 8, 2],
    ])
    const segunda = sesion(banca, [
      [60, 9, 2],
      [60, 6, 2],
      [60, 9, 2],
    ])
    expect(proponerPersonal(dos(primera))).toMatchObject({ tipo: "baja", pesoKg: 57.5 })
    expect(objetivos(dos(segunda))).toEqual([
      [60, 9],
      [57.5, 8],
      [57.5, 8],
    ])
    expect(proponerPersonal(entrada(tope, segunda))?.pesoKg).toBe(60)
    expect(proponerPersonal(dos(uniforme(7, 60, 3)))?.pesoKg).toBe(60)
  })
  it("C. Un solo peso pautado deja la decisión entera a la regla general", () => {
    for (const pesoKg of [60, 62.5]) {
      const e = { ...banca, series: banca.series.map((s, i) => (i === 1 ? { ...s, pesoKg } : s)) }
      const p = proponerPersonal({ ...entrada(uniforme(6), tope), ejercicio: e })
      if (pesoKg === 60) expect(p).toMatchObject({ base: "general", pesoKg: 62.5, tipo: "sube" })
      else expect(p).toBeNull()
    }
  })
  it("D. Explica la bajada de la última serie y deja el peso común vacío", () => {
    const s = sesion(banca, [
      [60, 9, 2],
      [60, 9, 2],
      [60, 7, 2],
    ])
    expect(proponerPersonal(dos(s))).toMatchObject({
      tipo: "baja",
      pesoKg: null,
      titulo: "Hoy, 60 kg y la última con 57,5 kg",
    })
  })
  it("respeta el salto fijado en ambos sentidos y el tope del diez por ciento", () => {
    const e = { ...banca, subidaKg: 1.25 }
    expect(proponerPersonal(dos(uniforme(15, 100, 5, e)))?.pesoKg).toBe(101.25)
    expect(proponerPersonal(dos(uniforme(6, 100, 1, e)))?.pesoKg).toBe(98.75)
    expect(proponerPersonal(dos(uniforme(15, 100, 5)))?.pesoKg).toBe(110)
    const exceso = sesion(banca, [
      [40, 10, 2],
      [80, 6, 1],
      [80, 6, 1],
    ])
    expect(proponerPersonal(entrada(exceso))?.pesoKg).toBe(42.5)
    expect(proponerPersonal(entrada(uniforme(9, 40), uniforme(6, 80)))?.pesoKg).toBe(42.5)
  })
  it("permite un salto grande en mancuernas ligeras solo si lo permite la regla actual", () => {
    const e = { ...banca, nombre: "Elevaciones laterales con mancuernas" }
    const justo = uniforme(10, 6, 2, e)
    for (const caso of [entrada(justo), dos(justo)]) {
      const p = proponerPersonal(caso)!
      expect(p.pesoKg).toBe(6)
      expect(p.motivo).not.toContain("12")
      expect(p.series.map((s) => s.reps)).toEqual([10, 10, 10])
    }
    expect(proponerPersonal(entrada(justo, uniforme(12, 6, 2, e)))?.pesoKg).toBe(7)
    expect(proponerPersonal(entrada(justo, uniforme(10, 6, 4, e)))?.pesoKg).toBe(7)
  })
  it("con peso corporal nunca añade kilos ni pide más de lo pautado", () => {
    const e = { ...banca, tipoCarga: "sinCarga" as const, nombre: "Flexiones" }
    const s = uniforme(10, null, 2, e)
    for (const caso of [entrada(s), dos(s)]) {
      const p = proponerPersonal(caso)!
      expect(p).toMatchObject({ tipo: "sube", pesoKg: null })
      expect(p.titulo + p.motivo).not.toMatch(/11|kg|suma/i)
      expect(p.series.every((m) => m.pesoKg === null && m.reps === 10)).toBe(true)
    }
    expect(objetivos(dos(uniforme(8, null, 2, e)))).toEqual([
      [null, 8],
      [null, 8],
      [null, 9],
    ])
  })
  it("respeta cuándo pregunta el entrenador por la reserva", () => {
    const e = { ...banca, modoRir: "alFinalizarEjercicio" as const }
    expect(
      proponerPersonal(
        dos(
          sesion(e, [
            [60, 10],
            [60, 10],
            [60, 10, 2],
          ]),
        ),
      )?.tipo,
    ).toBe("sube")
    expect(
      proponerPersonal(dos(uniforme(10, 60, null, { ...banca, modoRir: "desactivado" })))?.tipo,
    ).toBe("sube")
    expect(proponerPersonal(dos(uniforme(10, 60, null)))?.tipo).toBe("igual")
  })
  it("respeta cada rango aunque cambie entre series", () => {
    const e = {
      ...banca,
      series: [banca.series[0]!, ejercicio(12, 15).series[0]!, ejercicio(6, 6).series[0]!],
    }
    const s = sesion(e, [
      [60, 12, 2],
      [60, 11, 3],
      [60, 8, 2],
    ])
    expect(objetivos(dos(s))).toEqual([
      [60, 10],
      [60, 12],
      [60, 6],
    ])
  })
})

describe("Día y fase", () => {
  it.each([entrada(tope), dos(tope)])("respeta las condiciones de seguridad (caso %#)", (e) => {
    expect(proponerPersonal({ ...e, ajustes: { factorCarga: 0.9 } })).toBeNull()
    expect(proponerPersonal({ ...e, ajustes: { factorCarga: 1.1 } })).toBeNull()
    expect(proponerPersonal({ ...e, ajustes: { factorCarga: 1 } })?.tipo).toBe("sube")
    expect(proponerPersonal({ ...e, ajustes: { factorSeries: 0.5 } })?.tipo).toBe("igual")
    expect(proponerPersonal({ ...e, checkin: { sensacion: 5, molestia: "dolor" } })?.tipo).toBe(
      "igual",
    )
    expect(proponerPersonal({ ...e, checkin: { sensacion: 4, molestia: "agujetas" } })?.tipo).toBe(
      "sube",
    )
    expect(proponerPersonal({ ...e, hoy: "2027-02-22" })?.tipo).toBe("igual")
    expect(proponerPersonal({ ...e, hoy: "2027-02-21" })?.tipo).toBe("sube")
  })
  it.each([1, 2])("con sensación %i elige el extremo conservador", (sensacion) => {
    const e = { ...dos(tope), checkin: { sensacion, molestia: "nada" as const } }
    expect(objetivos(e)).toEqual([
      [60, 8],
      [60, 8],
      [60, 8],
    ])
  })
  it("F. Al terminar usa los mismos objetivos, cambia la perspectiva y calla en descarga", () => {
    for (const e of [entrada(tope), dos(tope), dos(uniforme(9))]) {
      const p = personalParaLaProxima(e)!
      expect(p.series).toEqual(proponerPersonal(e)?.series)
      expect(p.titulo).toMatch(/^La próxima vez, /)
      expect(p.motivo).toContain("Hoy has hecho")
      expect(personalParaLaProxima({ ...e, ajustes: { factorSeries: 0.5 } })).toBeNull()
    }
  })
})

describe("Comprobaciones con historiales sintéticos", () => {
  it("mantiene el ritmo de subidas de la regla general durante doce semanas sin contradicciones", () => {
    const historial: SesionDeHistorial[] = []
    let kg = 60
    for (let semana = 0; semana < 12; semana++) {
      const actual = uniforme(8 + (semana % 3), kg)
      historial.push(actual)
      const general = proponerCarga({ ejercicio: banca, hechas: actual.series })!
      const p = proponerPersonal(entrada(...historial))!
      expect(p).toMatchObject({ tipo: general.tipo, pesoKg: general.pesoKg })
      kg = p.pesoKg!
    }
    expect(kg).toBe(70)
  })

  it("respeta material, rangos, pesos comunes, topes y pausas en 20 000 historiales", () => {
    // Semilla fija para que un fallo siempre se pueda reproducir.
    let semilla = 17
    const elegir = (n: number) => {
      semilla = (semilla * 48271) % 2147483647
      return semilla % n
    }
    const nombres = [
      "Press con barra",
      "Sentadilla con barra",
      "Curl con mancuernas",
      "Swing con kettlebell",
    ]
    for (let caso = 0; caso < 20000; caso++) {
      const e = {
        ...banca,
        nombre: nombres[elegir(nombres.length)]!,
        subidaKg: elegir(6) ? undefined : 1.25,
      }
      const peso = 2 + elegir(100)
      const historial = Array.from({ length: 1 + elegir(7) }, () =>
        sesion(
          e,
          e.series.map(() => [
            elegir(4) ? peso : 1 + elegir(100),
            5 + elegir(10),
            elegir(5) ? elegir(6) : null,
          ]),
        ),
      )
      const dolor = elegir(9) === 0
      const descarga = elegir(10) === 0
      const ausencia = elegir(8) === 0
      const p = proponerPersonal({
        ...entrada(...historial),
        hoy: ausencia ? "2027-02-22" : hoy,
        ajustes: { factorSeries: descarga ? 0.6 : 1 },
        checkin: { sensacion: 4, molestia: dolor ? "dolor" : "nada" },
      })!
      const marcas = historial.slice(-MAX_SESIONES).flatMap((s) => s.series)
      const mayor = Math.max(0, ...marcas.filter((m) => m.reps >= 8).map((m) => m.pesoKg!))
      const comun = p.series.every((s) => s.pesoKg === p.series[0]!.pesoKg)
      const error = (mensaje: string) => {
        throw new Error(`${mensaje} en el caso ${caso}: ${JSON.stringify({ historial, p })}`)
      }
      if (p.series.length !== 3 || p.pesoKg !== (comun ? p.series[0]!.pesoKg : null))
        error("Peso común")
      if ((dolor || descarga || ausencia) && p.tipo === "sube") error("Subida en pausa")
      if (p.motivo.split(".").length > 3) error("Motivo")
      if (
        /RIR|e1RM/.test(p.motivo) &&
        (p.base !== "general" ||
          p.motivo !== proponerCarga({ ejercicio: e, hechas: historial.at(-1)!.series })?.motivo)
      )
        error("Siglas ajenas al motivo original")
      for (const [i, s] of p.series.entries()) {
        const kg = s.pesoKg!
        if (kg <= 0 || !Number.isInteger(s.reps) || s.reps < 8 || s.reps > 10 || s.numero !== i + 1)
          error("Objetivo")
        if (p.base === "personal" && i && kg > p.series[i - 1]!.pesoKg!) error("Orden")
        if (!marcas.some((m) => Number.isInteger((kg - m.pesoKg!) / saltoDeCarga(e, m.pesoKg!)!)))
          error("Material")
        if (mayor && kg > mayor * 1.1) {
          const general = proponerCarga({ ejercicio: e, hechas: historial.at(-1)!.series })!
          if (
            general.tipo !== "sube" ||
            kg !== general.pesoKg ||
            kg > mayor + saltoDeCarga(e, mayor)!
          )
            error("Tope")
        }
      }
    }
  })
})

describe("Calidad del historial", () => {
  it("una descarga reciente no sustituye al último rendimiento normal", () => {
    const descarga = { ...uniforme(6, 35), especial: true }
    const e = entrada(tope, tope, descarga)
    expect(proponerPersonal(e)).toEqual(proponerPersonal(dos(tope)))
    expect(personalParaLaProxima(e)?.motivo).not.toContain("Hoy has hecho")
  })
  it("no da una propuesta en calentamiento ni en series por tiempo", () => {
    expect(
      proponerPersonal({ ...dos(tope), ejercicio: { ...banca, seccion: "calentamiento" } }),
    ).toBeNull()
    expect(
      proponerPersonal({
        ...dos(tope),
        ejercicio: {
          ...banca,
          series: [{ id: "1", tipoMedicion: "tiempo", segundos: 45, pesoKg: null }],
        },
      }),
    ).toBeNull()
  })
  it("mantiene el peso reducido mientras siga costando llegar al máximo", () => {
    const s = sesion(banca, [
      [60, 10, 2],
      [60, 9, 2],
      [57.5, 8, 2],
    ])
    expect(proponerPersonal(dos(s))?.series.map((serie) => serie.pesoKg)).toEqual([60, 60, 57.5])
  })
  it("explica por qué sigue con menos peso en la última, no el intento de hace semanas", () => {
    const propuesta = proponerPersonal(
      entrada(
        sesion(
          banca,
          [
            [60, 10, 2],
            [60, 9, 2],
            [60, 6, 1],
          ],
          "2027-01-15",
        ),
        sesion(banca, [
          [60, 8, 2],
          [60, 8, 2],
          [57.5, 8, 2],
        ]),
      ),
    )
    expect(propuesta?.series.map((s) => s.pesoKg)).toEqual([60, 60, 57.5])
    expect(propuesta?.motivo).toBe("En la serie 3 sigue con 57,5 kg hasta llegar a 10.")
  })
})

function anterior(s: SesionDeHistorial): Anterior {
  const series = s.series.map(({ numero, pesoKg, reps, rir }) => ({
    numero,
    valores: { tipoMedicion: "repeticiones" as const, pesoKg, repeticiones: reps, rir },
  }))
  return {
    ejercicioId: s.prescrito.ejercicioId,
    fecha: s.fecha,
    series,
    valores: series[0]!.valores,
  }
}

// La carga ideal permite completar el centro del rango en la primera serie.
function simular(crecimiento: number, personal: boolean, variable: boolean, perdida = 0) {
  let total = 0,
    ajustadas = 0,
    cortas = 0
  const pautas = [
    [4, 6, 2, 100],
    [6, 9, 3, 80],
    [8, 10, 3, 65],
    [8, 12, 4, 50],
    [10, 15, 3, 30],
    [12, 18, 3, 8],
  ] as const
  for (const [min, max, cantidad, ideal] of pautas) {
    const e = ejercicio(min, max, 2, cantidad)
    if (ideal <= 30) e.nombre = "Curl con mancuernas"
    for (let semilla = 1; semilla <= 40; semilla++) {
      let estado = semilla * 12347
      const azar = () => (estado = (estado * 48271) % 2147483647) / 2147483647
      const inicio = ideal * (0.6 + azar() * 0.1)
      const salto = saltoDeCarga(e, inicio)!
      const inferior = Math.ceil((ideal * 0.6) / salto)
      const superior = Math.floor((ideal * 0.7) / salto)
      let peso = Math.min(superior, Math.max(inferior, Math.round(inicio / salto))) * salto
      const fatiga = variable ? 0.8 + azar() * 1.8 : 0.6 + azar() * 1.1
      const historial: SesionDeHistorial[] = []
      // Los perfiles con pérdida porcentual parten de su carga ideal.
      if (perdida) peso = ideal
      for (let semana = 0; semana < 12; semana++) {
        const fecha = new Date(Date.UTC(2027, 0, 1 + 7 * semana)).toISOString().slice(0, 10)
        const previa = historial.at(-1)
        const propia = personal ? proponerPersonal({ ejercicio: e, historial, hoy: fecha }) : null
        const general = !personal && previa ? propuestaDeHoy(e, anterior(previa), fecha) : null
        peso = propia?.series[0]?.pesoKg ?? general?.pesoKg ?? previa?.series[0]?.pesoKg ?? peso
        const fuerza =
          ideal * (1 + crecimiento) ** semana * (1 + (variable ? 0.12 : 0.06) * (azar() - 0.5))
        const registros = new Map<string, SerieReal>()
        const marcas: Marca[] = []
        for (const [i, pauta] of e.series.entries()) {
          const ajuste = ajusteEntreSeries(e, registros, i + 1)
          if (ajuste?.pesoKg) peso = ajuste.pesoKg
          else if (i && propia?.series[i - 1]?.pesoKg === peso) peso = propia.series[i]!.pesoKg!
          const fuerzaEnSerie = fuerza * (1 - perdida) ** i
          const capacidad =
            (min + max) / 2 +
            2 +
            (1 - peso / fuerzaEnSerie) / 0.04 -
            (perdida ? 0 : i * fatiga) +
            azar() -
            0.5
          const reps = Math.max(1, Math.min(max, Math.round(capacidad - 2 + azar() - 0.5)))
          const real = Math.max(0, capacidad - reps)
          const rir = Math.min(5, Math.max(0, Math.round(real + azar() - 0.5)))
          total++
          if (reps < min) cortas++
          else if (Math.abs(real - 2) <= 1.5) ajustadas++
          marcas.push([peso, reps, rir])
          registros.set(pauta.id, {
            serieId: pauta.id,
            hecha: true,
            valor: String(reps),
            peso: String(peso),
            rir,
          })
        }
        historial.push(sesion(e, marcas, fecha))
      }
    }
  }
  return { ajustadas: (100 * ajustadas) / total, cortas: (100 * cortas) / total }
}

describe.each([false, true])(
  "Doce semanas con ajuste entre series y variación diaria alta %s",
  (variable) => {
    it.each([
      ["pierde fuerza", -0.01, 0.03],
      ["se cansa mucho", 0.005, 0.1],
      ["principiante rápido", 0.025, 0],
      ["empezó muy ligero", 0.003, 0],
    ] as const)("%s", (_, crecimiento, perdida) => {
      const general = simular(crecimiento, false, variable, perdida)
      const personal = simular(crecimiento, true, variable, perdida)
      expect(personal.ajustadas).toBeGreaterThanOrEqual(general.ajustadas - 1)
      expect(personal.cortas).toBeLessThanOrEqual(general.cortas)
    })
  },
)

describe("Regresiones del banco de progreso", () => {
  it("parte de los últimos kilos conseguidos aunque haya un peso anterior en común", () => {
    const anterior = sesion(banca, [
      [50, 10, 5],
      [55, 10, 5],
      [60, 10, 4],
    ])
    const ultima = sesion(banca, [
      [60, 10, 4],
      [62.5, 10, 4],
      [65, 9, 2],
    ])
    expect(proponerPersonal(entrada(anterior, ultima))?.pesoKg).toBe(65)
  })
  it("confirma el déficit con pesos cercanos, sin extrapolar más del 15 %", () => {
    const actual = sesion(banca, [
      [65, 9, 2],
      [65, 9, 2],
      [65, 7, 2],
    ])
    expect(objetivos(entrada(uniforme(8, 60), actual))).toEqual([
      [65, 8],
      [65, 8],
      [62.5, 8],
    ])
    expect(proponerPersonal(entrada(uniforme(8, 55), actual))?.pesoKg).toBe(65)
    expect(proponerPersonal(entrada(uniforme(10, 60), actual))?.pesoKg).toBe(65)
  })
  it("recuerda un fallo con el peso propuesto hasta confirmar o ganar reserva", () => {
    const fallo = sesion(banca, [
      [62.5, 6, 2],
      [62.5, 6, 2],
      [62.5, 5, 2],
    ])
    expect(proponerPersonal(entrada(tope, fallo))?.pesoKg).toBe(60)
    const p = proponerPersonal(entrada(tope, fallo, tope))!
    expect(p).toMatchObject({ tipo: "igual", pesoKg: 60 })
    expect(p.motivo).toMatch(/62,5 kg.*6/)
    expect(proponerPersonal(entrada(tope, fallo, tope, tope))?.pesoKg).toBe(62.5)
    expect(proponerPersonal(entrada(tope, fallo, uniforme(10, 60, 3)))?.pesoKg).toBe(62.5)
    expect(proponerPersonal(entrada(tope, fallo, tope, uniforme(9), tope))?.pesoKg).toBe(60)
  })
  it("tras dos topes admite el salto de mancuerna solo si todas las series lo absorben", () => {
    const e = { ...ejercicio(12, 18), nombre: "Curl con mancuernas" }
    const s = uniforme(18, 8, 2, e)
    expect(proponerPersonal(entrada(s))?.pesoKg).toBe(8)
    expect(proponerPersonal(dos(s))).toMatchObject({ tipo: "sube", pesoKg: 9 })
    expect(proponerPersonal(entrada(uniforme(18, 8, 1, e), s))?.pesoKg).toBe(8)
    expect(
      proponerPersonal(dos(uniforme(18, 8, 2, { ...e, series: ejercicio(16, 18).series })))?.pesoKg,
    ).toBe(8)
    expect(
      proponerPersonal({ ...dos(s), checkin: { sensacion: 4, molestia: "dolor" } })?.pesoKg,
    ).toBe(8)
  })
  it.each<Partial<EntradaPersonal>>([
    { hoy: "2027-03-15" },
    { checkin: { sensacion: 3, molestia: "dolor" } },
    { ajustes: { factorSeries: 0.6 } },
  ])("una pausa no cancela la bajada y respeta el máximo más reciente (caso %#)", (pausa) => {
    const e = ejercicio(7, 10)
    const mal = uniforme(4, 37.5, 1, e)
    const general = proponerCarga({ ejercicio: e, hechas: mal.series })!
    for (const datos of [entrada(mal), entrada(uniforme(9, 37.5, 2, e), mal)]) {
      expect(proponerPersonal({ ...datos, ...pausa })).toMatchObject({
        tipo: "baja",
        pesoKg: general.pesoKg,
      })
    }
    const parcial = sesion(banca, [[35, 8, 2]])
    const p = proponerPersonal({ ...entrada(tope, tope, parcial), ...pausa })!
    expect(p.series.every((s) => s.pesoKg! <= 35)).toBe(true)
  })
  it("cuenta desde la última sesión aunque quedaran series sin hacer", () => {
    const normal = { ...tope, fecha: "2026-12-04" }
    const parcial = sesion(banca, [[60, 9, 2]], "2026-12-25")
    expect(proponerPersonal(entrada(normal, normal, parcial))?.motivo).toContain("5 semanas")
  })
  it("deja 32,5 si el tope es 33 y recorta 35 al mayor peso posible", () => {
    const e = ejercicio(4, 6)
    const caso = (kg: number) =>
      entrada(
        sesion(e, [
          [kg, 2, 2],
          [30, 9, 2],
          [25, 3, 2],
        ]),
      )
    expect(proponerPersonal(caso(35))?.pesoKg).toBe(32.5)
    expect(proponerPersonal(caso(37.5))?.pesoKg).toBe(32.5)
  })
  it("mantiene la orientación general y explica la reserva cuando decide la capacidad", () => {
    const s = uniforme(9)
    expect(proponerPersonal(entrada(s))?.motivo).toBe(
      proponerCarga({ ejercicio: banca, hechas: s.series })?.motivo,
    )
    const curl = sesion(ejercicio(10, 15, 1), [
      [12, 12, 3],
      [12, 12, 2],
      [12, 12, 1],
    ])
    expect(proponerPersonal(dos(curl))?.motivo).toMatch(/3.*13/)
  })
  it("cuando elimina la búsqueda inicial de peso copia las primeras repeticiones efectivas", () => {
    const remo = sesion(banca, [
      [40, 12, 3],
      [42.5, 10, 3],
      [42.5, 10, 1],
    ])
    expect(objetivos(entrada(remo))).toEqual([
      [42.5, 10],
      [42.5, 10],
      [42.5, 10],
    ])
  })
})
