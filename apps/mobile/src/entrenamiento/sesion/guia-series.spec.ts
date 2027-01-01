import type { Anterior, EjercicioPrescrito } from "@alpha-omega/shared"
import { describe, it, expect } from "@jest/globals"
import { desdePrescripcion } from "../registro-modelo"
import { cargaDePartida } from "./campos-serie"
import type { PropuestaPersonal } from "./progreso-personal"
import {
  serieParaReanudar,
  proximoEjercicio,
  serieGuiada,
  marcaDeSerie,
  registroEnDosColumnas,
} from "./guia-series"
import { indiceDeSesion } from "./selector-sesion"
import { materialDelEjercicio } from "../../catalogo-ejercicios/material-ejercicio"
import { imagenDeEjercicio } from "./imagenes-ejercicio"

const remo: EjercicioPrescrito = {
  id: "original",
  nombre: "Remo con barra",
  ejercicioId: "remo",
  tipoCarga: "conCargaExterna",
  indicaciones: null,
  series: [
    { id: "a", tipoMedicion: "repeticiones", pesoKg: 20, repeticiones: 10 },
    { id: "b", tipoMedicion: "tiempo", pesoKg: null, segundos: 30 },
    { id: "c", tipoMedicion: "repeticiones", pesoKg: null, repeticiones: 8 },
  ],
}
const previa: Anterior = {
  ejercicioId: "remo",
  fecha: "2026-10-21T12:00:00.000Z",
  valores: { tipoMedicion: "repeticiones", pesoKg: 47.5, repeticiones: 8 },
  series: [{ numero: 3, valores: { tipoMedicion: "repeticiones", pesoKg: 42.5, repeticiones: 6 } }],
}
function preparar(ejercicios = [remo]) {
  return desdePrescripcion({ nombre: "Rutina", ejercicios }).series
}

describe("Registro por series", () => {
  const libre: EjercicioPrescrito = {
    ...remo,
    series: ["a", "b", "c"].map((id) => ({
      id,
      tipoMedicion: "repeticiones",
      pesoKg: null,
      repeticiones: 8,
      repeticionesMax: 12,
    })),
  }
  const propuesta: PropuestaPersonal = {
    base: "personal",
    tipo: "baja",
    desdeKg: 20,
    pesoKg: null,
    titulo: "Hoy, 20 kg y la última con 17,5 kg",
    motivo: "Deja margen en la última.",
    series: [20, 20, 17.5].map((pesoKg, i) => ({ numero: i + 1, pesoKg, reps: 12 - i })),
  }

  it("cumplir los dos primeros pesos no oculta el tercero ni anota el objetivo", () => {
    const registros = preparar([libre])
    for (const real of registros.slice(0, 2))
      Object.assign(real, { hecha: true, peso: "20", valor: "10", rir: 2 })
    expect(serieGuiada(libre, registros, null, previa, 1, propuesta)).toMatchObject({
      numero: 3,
      valores: { peso: "17,5", valor: "8" },
      objetivoDeHoy: { reps: 10 },
      ajuste: null,
    })
    expect(registros[2]).toMatchObject({ peso: "", valor: "" })
  })

  it("propaga la carga propia, respeta las omitidas y mantiene el consejo entre series", () => {
    const registros = preparar([libre])
    Object.assign(registros[0]!, { hecha: true, peso: "22,5", valor: "5", rir: 0 })
    Object.assign(registros[1]!, { omitida: true, peso: "30" })
    expect(serieGuiada(libre, registros, null, previa, 1, propuesta)).toMatchObject({
      numero: 3,
      sugerencia: 22.5,
      ajuste: { tipo: "baja", desdeKg: 22.5 },
    })
  })

  it.each([
    "RÉMO CON BARRA",
    "  press de banca (con barra) ",
    "Press militar",
    "Sentadilla",
    "Peso muerto",
    "Jalon al pecho",
    "Dead bug",
  ])("localiza una foto conocida para %s sin depender de tildes o puntuación", (nombre) =>
    expect(imagenDeEjercicio(nombre)).toBeDefined(),
  )
  it.each([
    "Press de banca en máquina",
    "Sentadilla frontal",
    "Peso muerto a una pierna",
    "Remo con barra T",
    "Plancha con rotación",
    "",
  ])("no usa una imagen de otra variante para «%s»", (nombre) => {
    expect(imagenDeEjercicio(nombre)).toBeUndefined()
  })
  it("se mantiene en la instancia correcta si se elige un identificador ajeno", () => {
    const reales = preparar()
    reales[0]!.hecha = true
    reales[1]!.omitida = true
    expect(serieGuiada(remo, reales, "otra")?.numero).toBe(3)
    expect(serieGuiada(remo, reales, "a")?.numero).toBe(1)
    expect(serieGuiada(remo, [], null)).toBeNull()
  })
  it("excluye cargas omitidas y de otra unidad, incluso con una pauta de fase", () => {
    const reales = preparar()
    Object.assign(reales[0]!, { omitida: true, peso: "95", valor: "8" })
    Object.assign(reales[1]!, { hecha: true, peso: "80", valor: "25" })
    const libre = serieGuiada(remo, reales, "c", previa)
    expect(libre?.valores).toEqual({ peso: "42,5", valor: "8" })
    expect(libre?.referencias).toEqual([
      { tipo: "anterior", origen: "Última vez", valores: { peso: "42,5", valor: "6" } },
    ])
    expect(serieGuiada(remo, reales, "b", previa, 0.8)?.sugerencia).toBeNull()
    expect(cargaDePartida(remo, reales, "x", 40, previa)).toBeNull()
  })
  it("acepta cero, respeta la pauta y jamás usa marcas de otro ejercicio", () => {
    const reales = preparar()
    expect(serieGuiada(remo, reales, "a", previa, 0.9)?.sugerencia).toBe(20)
    const otra = { ...previa, ejercicioId: "banca" }
    expect(serieGuiada(remo, reales, "c", otra, 1.1)?.sugerencia).toBeNull()
    expect(serieGuiada(remo, reales, "c", otra)?.referencias).toEqual([])
    Object.assign(reales[0]!, { hecha: true, peso: "0", valor: "12" })
    expect(serieGuiada(remo, reales, "c", previa)?.sugerencia).toBe(0)
    expect(serieGuiada(remo, reales, "c", previa)?.referencias.at(-1)).toMatchObject({
      tipo: "hoy",
      valores: { peso: "0", valor: "12" },
    })
  })
  it("solo repite una serie compatible, incluso con un ejercicio que cambió de tipo de carga", () => {
    const sinCarga: EjercicioPrescrito = {
      ...remo,
      tipoCarga: "sinCarga",
      series: [{ ...remo.series[2]!, pesoKg: null }],
    }
    const antes = { ...previa, series: [{ numero: 1, valores: previa.valores }] }
    expect(serieGuiada(sinCarga, preparar([sinCarga]), null, antes)?.referencias).toEqual([])
    expect(marcaDeSerie("distancia", { peso: "10", valor: "45" })).toBe("10 kg × 45 m")
    expect(marcaDeSerie("tiempo", { peso: "", valor: "30" })).toBe("30 s")
  })
  it("recorre los ejercicios que quedaron atrás antes de ofrecer el envío", () => {
    const ultimo: EjercicioPrescrito = {
      ...remo,
      id: "final",
      series: [{ ...remo.series[0]!, id: "otra" }],
    }
    const orden = [remo, ultimo]
    const reales = preparar(orden)
    reales[3]!.hecha = true
    expect(proximoEjercicio(orden, 1, reales)?.id).toBe("original")
    for (const real of reales.slice(0, 3)) real.omitida = true
    expect(proximoEjercicio(orden, 1, reales)).toBeUndefined()
  })
})

describe("Identidad en sesiones largas", () => {
  it.each([
    ["Press en multipower con barra", "Multipower"],
    ["Curl de bíceps en polea", "Polea"],
    ["REMO CON MANCUERNA", "Mancuernas"],
    ["Pesa rusa sobre la cabeza", "Kettlebell"],
    ["Hip thrust con banda elástica", "Banda"],
    ["Remo en suspensión", "Suspensión"],
    ["Aperturas en máquina", "Máquina"],
    ["Sentadilla frontal con barra", "Barra"],
    ["Abdominales con balón", "Balón"],
    ["Elevaciones con disco", "Disco"],
    ["Fondos en banco", "Banco"],
    ["Remo sin barra", undefined],
    ["Sentadilla isométrica", undefined],
    ["Press de banca inclinado", undefined],
    ["Ejercicio nuevo", undefined],
  ])("muestra solo material explícito para %s", (nombre, esperado) => {
    expect(materialDelEjercicio(nombre!)).toBe(esperado)
  })
  it("distingue la posición y objetivo de dos instancias y no confunde omitidas con pendientes", () => {
    const final: EjercicioPrescrito = {
      ...remo,
      id: "otra",
      series: [{ id: "d", tipoMedicion: "repeticiones", pesoKg: 27.5, repeticiones: 12 }],
    }
    const series = preparar([remo, final])
    series[0]!.hecha = true
    series[1]!.omitida = true
    series[2]!.hecha = true
    const datos = indiceDeSesion([remo, final], new Map([["remo", "espalda"]]), series)
    expect(datos.size).toBe(2)
    expect(datos.get("original")).toMatchObject({
      posicion: 0,
      grupo: "espalda",
      pauta: "20 kg × 10",
      pendiente: false,
      completa: false,
      resumen: "2 de 3 series · 1 sin hacer",
    })
    expect(datos.get("otra")).toMatchObject({
      posicion: 1,
      pauta: "27,5 kg × 12",
      pendiente: true,
      clave: "2 remo con barra espalda",
    })
    expect(indiceDeSesion([remo], new Map(), series).get(remo.id)?.pauta).toBeNull()
  })
})

describe("disposición del registro", () => {
  it.each([
    [812, 375, 1, true],
    [640, 360, 1.2, true],
    [639, 360, 1, false],
    [812, 375, 1.5, false],
    [390, 844, 1, false],
    [1024, 768, 1, false],
    [680, 525, 1, false],
  ] as const)("pantalla %i × %i, escala %s", (width, height, fontScale, esperada) => {
    expect(registroEnDosColumnas({ width, height, fontScale })).toBe(esperada)
  })
})

it("distingue el cero de un RIR sin indicar y conserva el extremo abierto", () => {
  const datos = { peso: "52,5", valor: "9" }
  expect(marcaDeSerie("repeticiones", datos, 0)).toBe("52,5 kg × 9 · RIR 0")
  expect(marcaDeSerie("repeticiones", datos, 5)).toBe("52,5 kg × 9 · RIR 5+")
  expect(marcaDeSerie("repeticiones", datos, null)).toBe("52,5 kg × 9")
})

it("consultar por ID conserva la prioridad de las cargas y excluye las omitidas de otra unidad", () => {
  const ejercicio = { ...remo, series: [...remo.series, { ...remo.series[2]!, id: "otra" }] }
  const datos = preparar([ejercicio])
  datos[0]!.peso = "37,5"
  datos[1]!.peso = "120"
  datos[2]!.peso = "80"
  datos[2]!.omitida = true
  const indice = new Map(datos.map((d) => [d.serieId, d]))
  for (const s of ejercicio.series) {
    expect(cargaDePartida(ejercicio, indice, s.id, 45, previa)).toEqual(
      cargaDePartida(ejercicio, datos, s.id, 45, previa),
    )
  }
  expect(cargaDePartida(ejercicio, indice, "otra", 45, previa)).toBe(37.5)
  datos[0]!.peso = "0"
  expect(cargaDePartida(ejercicio, indice, "otra", 45, previa)).toBe(0)
  datos[0]!.peso = ""
  expect(cargaDePartida(ejercicio, indice, "otra", 45, previa)).toBe(45)
})

describe("Reanudar una serie de la guía", () => {
  it.each([{ rir: 0 }, { rir: 5 }, { peso: "0" }, { peso: "22,5" }, { valor: "13" }])(
    "reconoce un único valor propio %j",
    (cambio) => {
      const series = preparar()
      Object.assign(series[2]!, cambio)
      expect(serieParaReanudar(remo, series)).toBe("c")
      series[2]!.hecha = true
      expect(serieParaReanudar(remo, series)).toBeUndefined()
      series[2]!.hecha = false
      series[2]!.omitida = true
      expect(serieParaReanudar(remo, series)).toBeUndefined()
    },
  )

  it("distingue la única edición de la pauta ya rellenada, aunque incluya segundos", () => {
    const series = preparar()
    Object.assign(series[0]!, { peso: "20,0", valor: "10" })
    series[1]!.valor = "30"
    series[2]!.valor = "8"
    expect(serieParaReanudar(remo, series)).toBeUndefined()
    series[1]!.valor = "35"
    expect(serieParaReanudar(remo, series)).toBe("b")
    series[2]!.rir = 0
    expect(serieParaReanudar(remo, series)).toBeUndefined()
  })

  it("no cruza datos de otra aparición y deja intacta la propuesta si hay dos ediciones", () => {
    const series = preparar()
    series.push({ ...series[0]!, serieId: "otro", rir: 0, valor: "6" })
    expect(serieParaReanudar(remo, series)).toBeUndefined()
    series[1]!.valor = "30"
    expect(serieParaReanudar(remo, series)).toBe("b")
    series[2]!.valor = "8"
    expect(serieParaReanudar(remo, series)).toBeUndefined()
  })
})
