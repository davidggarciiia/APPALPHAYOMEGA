import { MarcarBandejaSchema, type MarcarBandeja } from "@alpha-omega/shared"
import { ErrorDePermiso } from "../lib/http"
import { type BuzonCliente } from "./cargar"
import { marcarLeidas } from "./lecturas"

const uuid = (n: number) => "10000000-0000-4000-8000-" + n.toString().padStart(12, "0")

function buzon(n: number): BuzonCliente {
  const id = uuid(n)
  return {
    id,
    nombre: "Clara Vidal",
    entrenamiento: {
      total: 9,
      sinLeer: 2,
      novedades: [
        {
          id: uuid(2000 + n),
          clienteId: id,
          sesionId: uuid(3000 + n),
          sesionNombre: "Fuerza A",
          tipo: "entrenamiento_enviado",
          autor: { id, nombre: "Clara Vidal", rol: "cliente" },
          creadaEn: "2026-10-28T10:00:00.000Z",
          leidaEn: null,
        },
      ],
    },
    seguimiento: { total: 0, sinLeer: 0, avisos: [] },
  }
}

function entorno() {
  const api = { novedades: jest.fn(), leerNovedades: jest.fn() }
  const seguimiento = { avisos: jest.fn(), leerAvisos: jest.fn() }
  const controlador = new AbortController()
  const envios: MarcarBandeja["clientes"][] = []
  const pedir = jest
    .fn()
    .mockImplementation(
      (
        _ruta: string,
        _esquema: unknown,
        op: { signal: AbortSignal; body: string; method: string },
      ) => {
        expect(op.signal).toBe(controlador.signal)
        expect(op.method).toBe("POST")
        const { clientes } = MarcarBandejaSchema.parse(JSON.parse(op.body))
        envios.push(clientes)
        return Promise.resolve({ leidas: clientes.length * 2 })
      },
    )
  return {
    api,
    seguimiento,
    pedir,
    envios,
    controlador,
    marcar: (clientes: BuzonCliente[]) =>
      marcarLeidas(clientes, pedir, api, seguimiento, controlador.signal),
  }
}

it("omite canales al día y divide 201 clientes pendientes en tres escrituras sin descargar su historial", async () => {
  const { marcar, envios, api, seguimiento } = entorno()
  const completo = buzon(1)
  completo.entrenamiento.sinLeer = 0
  completo.entrenamiento.novedades[0]!.leidaEn = "2026-10-29T10:00:00.000Z"
  const lista = Array.from({ length: 201 }, (_, i) => buzon(2 + i))
  await marcar([completo, ...lista])
  expect(envios.map((e) => e.length)).toEqual([100, 100, 1])
  expect(envios.flat()).toEqual(
    lista.map(({ id, entrenamiento }) => ({
      id,
      entrenamiento: { total: 9, ultimaId: entrenamiento.novedades[0]!.id },
      fotos: null,
    })),
  )
  expect(api.novedades).not.toHaveBeenCalled()
  expect(api.leerNovedades).not.toHaveBeenCalled()
  expect(seguimiento.avisos).not.toHaveBeenCalled()
  expect(seguimiento.leerAvisos).not.toHaveBeenCalled()
})

it("no escribe nada si una muestra se refiere a otra persona al final de la lista", async () => {
  const { marcar, pedir } = entorno()
  const lista = Array.from({ length: 101 }, (_, i) => buzon(1 + i))
  lista[100]!.entrenamiento.novedades[0]!.clienteId = uuid(1)
  await expect(marcar(lista)).rejects.toBeInstanceOf(ErrorDePermiso)
  expect(pedir).not.toHaveBeenCalled()
})

it("deja de escribir si se cierra la cuenta entre dos lotes", async () => {
  const { marcar, controlador, pedir } = entorno()
  pedir.mockImplementationOnce(() => {
    controlador.abort()
    return Promise.resolve({ leidas: 200 })
  })
  await marcar(Array.from({ length: 101 }, (_, i) => buzon(1 + i)))
  expect(pedir).toHaveBeenCalledTimes(1)
})

it("un fallo en el segundo lote no repite el primero ni intenta marcar aviso por aviso", async () => {
  const { marcar, pedir, api } = entorno()
  const caida = new Error("Sin respuesta")
  pedir.mockResolvedValueOnce({ leidas: 200 }).mockRejectedValueOnce(caida)
  await expect(marcar(Array.from({ length: 201 }, (_, i) => buzon(1 + i)))).rejects.toBe(caida)
  expect(pedir).toHaveBeenCalledTimes(2)
  expect(api.leerNovedades).not.toHaveBeenCalled()
})
