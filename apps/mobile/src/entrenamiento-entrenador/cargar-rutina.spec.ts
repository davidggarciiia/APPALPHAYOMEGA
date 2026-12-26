import { randomUUID } from "node:crypto"
import { cargarRutina, fichasDelPatron } from "./cargar-rutina"
import {
  catalogoEnMemoria,
  ejercicioDePrueba,
} from "../catalogo-ejercicios/pruebas/catalogo-en-memoria"
import { convertirSesion } from "./editor-modelo"

jest.mock("expo-crypto", () => ({
  randomUUID: jest.requireActual<typeof import("node:crypto")>("node:crypto").randomUUID,
}))
it("avisa de retirados y convierte la plantilla en una copia independiente", async () => {
  const e = ejercicioDePrueba(randomUUID(), "Remo", "espalda", [])
  const api = catalogoEnMemoria([e])
  await api.retirar(e.id)
  const patron = {
    sesiones: [
      {
        id: randomUUID(),
        nombre: "Fuerza",
        diaSemana: 1,
        ejercicios: [
          {
            id: randomUUID(),
            ejercicioId: e.id,
            indicaciones: null,
            series: [
              {
                id: randomUUID(),
                tipoMedicion: "repeticiones" as const,
                pesoKg: 20,
                repeticiones: 10,
              },
            ],
          },
        ],
      },
    ],
  }
  const copia = await cargarRutina(patron, api)
  expect(copia.retirados).toEqual(["Remo"])
  copia.sesiones[0]!.ejercicios[0]!.series[0]!.peso = "30"
  expect(convertirSesion(copia.sesiones[0]!).ejercicios[0]?.series[0]?.pesoKg).toBe(30)
  expect(patron.sesiones[0]?.ejercicios[0]?.series[0]?.pesoKg).toBe(20)
})

function prepararLotes(cantidad: number) {
  const fichas = Array.from({ length: cantidad }, (_, i) =>
    ejercicioDePrueba(randomUUID(), "Remo " + i, "espalda", [], i === 5 ? "retirado" : "publicado"),
  )
  const porId = new Map(fichas.map((e) => [e.id, e]))
  const ids = fichas.map((f) => f.id)
  const sesiones = []
  for (let i = 0; i < cantidad; i += 32) {
    sesiones.push({
      id: randomUUID(),
      nombre: "Fuerza",
      diaSemana: 1 + i / 32,
      ejercicios: [ids[0]!, ...ids.slice(i, i + 32)].map((ejercicioId) => ({
        id: randomUUID(),
        ejercicioId,
        indicaciones: null,
        series: [
          { id: randomUUID(), tipoMedicion: "repeticiones" as const, pesoKg: 10, repeticiones: 8 },
        ],
      })),
    })
  }
  const leer = jest.fn(async (id: string) => porId.get(id)!)
  const lote = jest.fn(async (lista: string[]) => lista.map((id) => porId.get(id)!))
  return { patron: { sesiones }, leer, lote, fichas, ids }
}
it("pide cada ficha una vez, excluye las disponibles y respeta el máximo de 40 por lote", async () => {
  const { patron, leer, lote, ids, fichas } = prepararLotes(85)
  const cargadas = await fichasDelPatron(patron, { leer, lote }, { [ids[0]!]: fichas[0]! })
  expect(lote.mock.calls.map(([lista]) => lista.length)).toEqual([40, 40, 4])
  expect(lote.mock.calls.flatMap(([lista]) => lista)).toEqual(ids.slice(1))
  expect(Object.keys(cargadas.fichas)).toEqual(ids)
  expect(cargadas.retirados).toEqual(["Remo 5"])
  expect(leer).not.toHaveBeenCalled()
  await fichasDelPatron(patron, { leer, lote }, cargadas.fichas)
  expect(lote).toHaveBeenCalledTimes(3)
})
it("limita la carga simultánea si no hay lotes y no vuelve a intentar la ruta por cada página", async () => {
  const { patron, ids, fichas } = prepararLotes(52)
  let enCurso = 0
  let maximo = 0
  const leer = jest.fn(async (id: string) => {
    maximo = Math.max(++enCurso, maximo)
    await Promise.resolve()
    enCurso--
    return fichas[ids.indexOf(id)]!
  })
  const lote = jest.fn(async () => null)
  await fichasDelPatron(patron, { leer, lote })
  expect(lote).toHaveBeenCalledTimes(1)
  expect(maximo).toBe(10)
  expect(leer).toHaveBeenCalledTimes(ids.length)
})
it("rechaza datos incompletos sin mezclar fichas ni mostrar un patrón a medias", async () => {
  const { patron, leer } = prepararLotes(3)
  await expect(fichasDelPatron(patron, { leer, lote: async () => [] })).rejects.toThrow(
    "Falta un ejercicio",
  )
  expect(leer).not.toHaveBeenCalled()
})

it("al cancelar una plantilla detiene los lotes, incluso con una respuesta tardía", async () => {
  const { patron, leer } = prepararLotes(85)
  const control = new AbortController()
  const lote = jest.fn(async (_ids: string[], signal?: AbortSignal) => {
    expect(signal).toBe(control.signal)
    control.abort()
    return null
  })
  await expect(fichasDelPatron(patron, { leer, lote }, {}, control.signal)).rejects.toThrow(
    "cancelada",
  )
  expect(lote).toHaveBeenCalledTimes(1)
  expect(leer).not.toHaveBeenCalled()
})
