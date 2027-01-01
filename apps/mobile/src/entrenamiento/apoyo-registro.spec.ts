import type {
  Anterior,
  ApoyoRegistro,
  EjercicioPrescrito,
  SesionCliente,
} from "@alpha-omega/shared"
import { describe, expect, it, jest } from "@jest/globals"
import { ErrorDelServidor, ErrorDePermiso } from "../lib/http"
import type { ApiEntrenamiento } from "./api"
import {
  leerApoyo,
  leerHistorial,
  propuestasDeHoy,
  SIN_APOYO,
  SIN_HISTORIAL,
} from "./apoyo-registro"

const banca: EjercicioPrescrito = {
  id: "prescrito-1",
  ejercicioId: "banca",
  nombre: "Press banca",
  tipoCarga: "conCargaExterna",
  indicaciones: null,
  series: [{ id: "p1", tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8 }],
}
const sesion: SesionCliente = {
  agenda: {
    id: "sesion",
    clienteId: "cliente",
    fechaOriginal: "2026-10-29",
    fechaActual: "2026-10-29",
    estado: "abierta",
    revision: 1,
  },
  prescripcion: { nombre: "Empuje", ejercicios: [banca] },
  revisionPrescripcion: 3,
  permiteAjuste: true,
  enviadoEn: null,
  borrador: null,
}
const anterior: Anterior = {
  ejercicioId: "banca",
  fecha: "2026-10-21T12:00:00.000Z",
  valores: { tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8 },
  series: [
    { numero: 1, valores: { tipoMedicion: "repeticiones", pesoKg: 50, repeticiones: 8, rir: 2 } },
  ],
}
const respuesta: ApoyoRegistro = {
  sesionId: "sesion",
  fechaActual: "2026-10-29",
  revisionPrescripcion: 3,
  ejercicios: [
    {
      ejercicioId: "banca",
      ejercicioPrescritoId: "prescrito-1",
      grupoPrincipal: "pecho",
      anterior,
      incrementoKg: 1.25,
    },
  ],
}

function preparar() {
  const api = {
    apoyo: jest.fn<NonNullable<ApiEntrenamiento["apoyo"]>>().mockResolvedValue(respuesta),
    resultados: jest.fn<ApiEntrenamiento["resultados"]>().mockResolvedValue({ resultados: [] }),
    anteriores: jest
      .fn<ApiEntrenamiento["anteriores"]>()
      .mockResolvedValue({ anteriores: [anterior] }),
  }
  const abortar = new AbortController()
  const leer = (pauta = sesion) => leerApoyo(api, pauta, abortar.signal)
  return { api, leer, abortar }
}

describe("Apoyo durante la sesión", () => {
  it("pide una sola ventana para toda la sesión y descarta la respuesta al cerrar", async () => {
    const { api, abortar } = preparar()
    const leer = () => leerHistorial(api, "cliente", "sesion", abortar.signal)
    const pendiente = leer()
    expect(api.resultados).toHaveBeenCalledWith("cliente", 24, abortar.signal)
    abortar.abort()
    expect(await pendiente).toBe(SIN_HISTORIAL)
    expect(await leer()).toBe(SIN_HISTORIAL)
    expect(api.resultados).toHaveBeenCalledTimes(1)
  })

  it("sin historial mantiene la propuesta general salvo una subida con dolor", async () => {
    const { leer } = preparar()
    const apoyo = await leer()
    const propuestas = propuestasDeHoy(sesion, apoyo, SIN_HISTORIAL, {
      sensacion: 3,
      molestia: "dolor",
    })
    expect(propuestas.has(banca.id)).toBe(false)
    expect(propuestasDeHoy(sesion, apoyo, SIN_HISTORIAL).get(banca.id)?.pesoKg).toBe(52.5)
  })

  it("entrega a la regla el historial del movimiento y devuelve la propuesta por instancia", () => {
    const ejercicio = { ...banca, series: banca.series.map((s) => ({ ...s, pesoKg: null })) }
    const pauta = { ...sesion, prescripcion: { ...sesion.prescripcion, ejercicios: [ejercicio] } }
    const historial = new Map([
      [
        banca.ejercicioId,
        ["2026-10-15", "2026-10-22"].map((fecha) => ({
          prescrito: ejercicio,
          fecha,
          series: [{ numero: 1, pesoKg: 50, reps: 8, rir: 2 }],
        })),
      ],
    ])
    expect(propuestasDeHoy(pauta, SIN_APOYO, historial).get(banca.id)).toMatchObject({
      base: "personal",
      pesoKg: 52.5,
      series: [{ numero: 1, pesoKg: 52.5, reps: 8 }],
    })
  })

  it("una única lectura devuelve las marcas por instancia y las zonas por movimiento", async () => {
    const { api, leer, abortar } = preparar()
    expect(await leer()).toEqual({
      anteriores: new Map([[banca.id, anterior]]),
      propuestas: new Map([
        [banca.id, expect.objectContaining({ tipo: "sube", pesoKg: 52.5, desdeKg: 50 })],
      ]),
      zonas: new Map([[banca.ejercicioId, "pecho"]]),
    })
    expect(api.apoyo).toHaveBeenCalledWith("sesion", abortar.signal)
    expect(api.apoyo).toHaveBeenCalledTimes(1)
    expect(api.anteriores).not.toHaveBeenCalled()
    expect(api.resultados).not.toHaveBeenCalled()
  })

  it.each([{ revisionPrescripcion: 2 }, { sesionId: "otra" }, { fechaActual: "2026-10-31" }])(
    "ignora una referencia obsoleta %j",
    async (cambio) => {
      const { api, leer } = preparar()
      api.apoyo.mockResolvedValue({ ...respuesta, ...cambio })
      expect(await leer()).toBe(SIN_APOYO)
      expect(api.resultados).not.toHaveBeenCalled()
    },
  )

  it("descarta una instancia inexistente o con otro ejercicio aunque tenga el mismo nombre", async () => {
    const { api, leer } = preparar()
    const fila = respuesta.ejercicios[0]!
    api.apoyo.mockResolvedValue({
      ...respuesta,
      ejercicios: [
        { ...fila, ejercicioPrescritoId: "prescrito-2" },
        { ...fila, ejercicioId: "sentadilla" },
      ],
    })
    expect(await leer()).toEqual(SIN_APOYO)
  })

  it("evita peticiones al cerrar, después del envío y si se cancela antes de empezar", async () => {
    const { api, leer, abortar } = preparar()
    expect(await leer({ ...sesion, enviadoEn: "2026-10-29T13:00:00.000Z" })).toBe(SIN_APOYO)
    expect(api.apoyo).not.toHaveBeenCalled()
    const enCurso = leer()
    abortar.abort()
    expect(await enCurso).toBe(SIN_APOYO)
    expect(await leer()).toBe(SIN_APOYO)
    expect(api.apoyo).toHaveBeenCalledTimes(1)
    expect(api.anteriores).not.toHaveBeenCalled()
  })

  it.each([new ErrorDePermiso(), new ErrorDelServidor(500), new TypeError("sin conexión")])(
    "nunca multiplica peticiones ante fallos de acceso, red o servidor",
    async (fallo) => {
      const { api, leer } = preparar()
      api.apoyo.mockRejectedValue(fallo)
      expect(await leer()).toBe(SIN_APOYO)
      expect(api.anteriores).not.toHaveBeenCalled()
      expect(api.resultados).not.toHaveBeenCalled()
    },
  )

  it("en el contrato anterior mantiene las marcas y la propuesta", async () => {
    const { api, leer } = preparar()
    api.apoyo.mockRejectedValue(new ErrorDelServidor(404))
    const apoyo = await leer()
    expect(apoyo.anteriores.get(banca.id)).toEqual(anterior)
    expect(apoyo.propuestas.get(banca.id)?.pesoKg).toBe(52.5)
    expect(api.anteriores).toHaveBeenCalledWith("sesion")
    expect(api.resultados).not.toHaveBeenCalled()
  })

  it("con el contrato anterior no asigna la misma marca a dos apariciones", async () => {
    const { api, leer } = preparar()
    api.apoyo.mockRejectedValue(new ErrorDelServidor(404))
    const duplicada: EjercicioPrescrito = {
      ...banca,
      id: "prescrito-2",
      seccion: "calentamiento",
      series: [{ ...banca.series[0]!, id: "p2" }],
    }
    const resultado = await leer({
      ...sesion,
      prescripcion: { ...sesion.prescripcion, ejercicios: [duplicada, banca] },
    })
    expect(resultado).toEqual(SIN_APOYO)
  })
})
