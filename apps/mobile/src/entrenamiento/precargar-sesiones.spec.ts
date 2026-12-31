import type { ListadoSesiones, SesionCliente } from "@alpha-omega/shared"

import { ErrorDeRed } from "../lib/http"
import { almacenDispositivo } from "./almacen-dispositivo"
import { claveSesion, nuevoDocumento } from "./documento-local"
import { hoyAgenda, sumarDias } from "./fechas"
import { olvidarPrecargas, precargarSesiones } from "./precargar-sesiones"

jest.mock("./almacen-dispositivo", () => ({
  almacenDispositivo: { leer: jest.fn(), guardar: jest.fn() },
}))

const CLIENTE = "10000000-0000-4000-8000-000000000001"
const id = (n: number): string => `20000000-0000-4000-8000-00000000000${n}`
const hoy = hoyAgenda()
const agenda = (n: number, dias: number) => ({
  id: id(n),
  clienteId: CLIENTE,
  fechaOriginal: sumarDias(hoy, dias),
  fechaActual: sumarDias(hoy, dias),
  estado: "abierta" as const,
  revision: 0,
})
const fila = (n: number, dias: number, enviadoEn: string | null = null) => ({
  agenda: agenda(n, dias),
  nombre: `Sesión ${n}`,
  enviadoEn,
})
const sesion = (n: number, cambios: Partial<SesionCliente> = {}): SesionCliente => ({
  agenda: agenda(n, 0),
  prescripcion: {
    nombre: "Empuje",
    ejercicios: [
      {
        id: "40000000-0000-4000-8000-000000000001",
        ejercicioId: "50000000-0000-4000-8000-000000000001",
        nombre: "Press banca",
        indicaciones: null,
        series: [
          {
            id: "30000000-0000-4000-8000-000000000001",
            tipoMedicion: "repeticiones",
            pesoKg: 40,
            repeticiones: 8,
          },
        ],
      },
    ],
  },
  revisionPrescripcion: 0,
  permiteAjuste: true,
  enviadoEn: null,
  borrador: null,
  ...cambios,
})
const leer = jest.mocked(almacenDispositivo.leer)
const guardar = jest.mocked(almacenDispositivo.guardar)
const leerCliente = jest.fn(async (pedido: string) => sesion(Number(pedido.at(-1))))
const precargar = (sesiones: ListadoSesiones["sesiones"], signal = new AbortController().signal) =>
  precargarSesiones(CLIENTE, { leerCliente }, sesiones, signal)

beforeEach(() => {
  olvidarPrecargas()
  leer.mockResolvedValue(null)
  guardar.mockResolvedValue(undefined)
})

it("guarda las tres próximas pendientes, en orden, y deja fuera pasadas y enviadas", async () => {
  await precargar([
    fila(5, 4),
    fila(4, 3),
    fila(1, 0),
    fila(2, 1, "2026-09-14T11:00:00.000Z"),
    fila(3, 2),
    fila(6, -1),
  ])
  expect(leerCliente.mock.calls.map(([pedido]) => pedido)).toEqual([id(1), id(3), id(4)])
  expect(guardar).toHaveBeenCalledTimes(3)
  expect(guardar).toHaveBeenCalledWith(CLIENTE, claveSesion(id(1)), nuevoDocumento(sesion(1)), {
    anterior: null,
  })
})

it("no vuelve a pedir lo que acaba de comprobar", async () => {
  await precargar([fila(1, 0)])
  await precargar([fila(1, 0)])
  expect(leerCliente).toHaveBeenCalledTimes(1)
})

it("no toca ni descarga una sesión con algo anotado", async () => {
  leer.mockResolvedValue({ ...nuevoDocumento(sesion(1)), secuencia: 1 })
  await precargar([fila(1, 0)])
  expect(leerCliente).not.toHaveBeenCalled()
  expect(guardar).not.toHaveBeenCalled()
})

it("renueva una copia sin estrenar solo si el plan ha cambiado", async () => {
  const local = nuevoDocumento(sesion(1))
  leer.mockResolvedValue(local)
  await precargar([fila(1, 0)])
  expect(guardar).not.toHaveBeenCalled()

  olvidarPrecargas()
  const nueva = sesion(1, { revisionPrescripcion: 1 })
  leerCliente.mockResolvedValueOnce(nueva)
  await precargar([fila(1, 0)])
  expect(guardar).toHaveBeenCalledWith(CLIENTE, claveSesion(id(1)), nuevoDocumento(nueva), {
    anterior: local,
  })
})

it("si se sale de la pantalla no escribe, y sin red lo intentará la próxima vez", async () => {
  const salida = new AbortController()
  leerCliente.mockImplementationOnce(async () => {
    salida.abort()
    return sesion(1)
  })
  await precargar([fila(1, 0)], salida.signal)
  expect(guardar).not.toHaveBeenCalled()

  leerCliente.mockRejectedValueOnce(new ErrorDeRed())
  await expect(precargar([fila(1, 0)])).rejects.toThrow()
  await precargar([fila(1, 0)])
  expect(guardar).toHaveBeenCalledTimes(1)
})
