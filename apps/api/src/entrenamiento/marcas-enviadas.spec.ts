import { jest } from "@jest/globals"
import type { Prisma } from "@prisma/client"
import type { PrismaService } from "../prisma/prisma.service.js"
import { MarcasEnviadas } from "./marcas-enviadas.js"

const documento = JSON.stringify({
  enviadoEn: "2026-10-19T12:00:00Z",
  prescripcion: { ejercicios: [] },
  series: [],
})
const fila = {
  id: "sesion",
  clienteId: "ana",
  version: 1,
  fecha: "2026-10-19",
  cambio: "7",
  documento,
}
type Fila = Omit<typeof fila, "documento"> & { documento: string | null }
function entorno() {
  const consultas: string[] = []
  const cache = new MarcasEnviadas()
  const leer = (filas: Fila[], ids = ["ana"]) =>
    cache.leer(
      {
        $queryRaw: (sql: Prisma.Sql) => {
          consultas.push(String(sql.values[0]))
          return Promise.resolve(filas)
        },
      } as unknown as PrismaService,
      ids,
      "2026-10-26",
    )
  return { consultas, cache, leer }
}

describe("Marcas de sesiones enviadas", () => {
  it("consulta de nuevo agenda y cartera y limita los identificadores al alcance actual", async () => {
    const { leer, consultas, cache } = entorno()
    try {
      await leer([fila, { ...fila, id: "otra", clienteId: "bea" }], ["ana", "bea"])
      const segunda = await leer([{ ...fila, fecha: "2026-10-22", documento: null }])
      expect(segunda).toEqual([
        {
          id: "sesion",
          clienteId: "ana",
          fecha: "2026-10-22",
          enviadoEn: "2026-10-19T12:00:00Z",
          ejercicios: [],
        },
      ])
      expect(consultas).toEqual(["{}", JSON.stringify({ sesion: "7" })])
      expect(await leer([])).toEqual([])
      await leer([fila])
      expect(consultas.at(-1)).toBe("{}")
    } finally {
      cache.vaciar()
    }
  })
  it("rechaza datos sin versión conocida o que no corresponden a su propietario", async () => {
    const { leer, cache } = entorno()
    try {
      await expect(leer([{ ...fila, documento: null }])).rejects.toThrow("historial")
      await leer([fila])
      await expect(leer([{ ...fila, cambio: "8", documento: null }])).rejects.toThrow("historial")
      await expect(leer([{ ...fila, clienteId: "bea", documento: null }], ["bea"])).rejects.toThrow(
        "historial",
      )
      await expect(leer([{ ...fila, version: 2 }])).rejects.toThrow("documento")
      await expect(leer([{ ...fila, documento: "{}" }])).rejects.toThrow("documento")
    } finally {
      cache.vaciar()
    }
  })
  it("libera las referencias aunque nadie vuelva a consultar el panel", async () => {
    jest.useFakeTimers()
    const { leer, cache, consultas } = entorno()
    try {
      await leer([fila])
      jest.advanceTimersByTime(299_999)
      await leer([fila])
      jest.advanceTimersByTime(1)
      await leer([fila])
      expect(consultas).toEqual(["{}", JSON.stringify({ sesion: "7" }), "{}"])
      cache.vaciar()
      expect(jest.getTimerCount()).toBe(0)
    } finally {
      cache.vaciar()
      jest.useRealTimers()
    }
  })
  it("acota la reutilización a las 4096 sesiones más recientes sin truncar los resultados", async () => {
    const { leer, consultas, cache } = entorno()
    try {
      expect(
        await leer(Array.from({ length: 4097 }, (_, i) => ({ ...fila, id: String(i) }))),
      ).toHaveLength(4097)
      await leer([])
      const valores = JSON.parse(consultas[1]!) as Record<string, string>
      expect(Object.keys(valores)).toHaveLength(4096)
      expect(valores["0"]).toBeUndefined()
      expect(valores["4096"]).toBe("7")
    } finally {
      cache.vaciar()
    }
  })
})
