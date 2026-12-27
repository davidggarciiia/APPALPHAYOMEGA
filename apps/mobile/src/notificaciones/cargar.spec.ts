import type { ListadoNovedades, UsuarioPublico } from "@alpha-omega/shared"
import type { ApiEntrenamiento } from "../entrenamiento/api"
import { listarUsuarios } from "../lib/api"
import { ErrorDelServidor } from "../lib/http"
import type { PeticionAutenticada } from "../lib/peticion-autenticada"
import { cargarNotificaciones } from "./cargar"

jest.mock("../lib/api", () => ({ listarUsuarios: jest.fn() }))

const pedir = jest
  .fn()
  .mockRejectedValue(new ErrorDelServidor(404)) as unknown as PeticionAutenticada
const entrenamiento = {
  novedades: jest.fn(async () => ({ novedades: [], total: 0, sinLeer: 2 })),
} as unknown as ApiEntrenamiento
const seguimiento = { avisos: jest.fn(async () => ({ avisos: [], sinLeer: 1 })) }

it("conserva el listado histórico bruto para paginar y no recorre páginas adicionales", async () => {
  const tipos = ["sesion_revisada", "sesion_revisada", "comentario", "molestia"] as const
  const lista: ListadoNovedades = {
    novedades: tipos.map((tipo, i) => ({
      id: String(i),
      tipo,
      clienteId: "cliente",
      sesionId: "sesion",
      sesionNombre: "Fuerza",
      autor: { id: "entrenador", nombre: "Ana", rol: "entrenador" },
      creadaEn: "2026-10-30T10:00:00Z",
      leidaEn: i === 0 ? "2026-10-30T10:01:00Z" : null,
    })),
    total: 4,
    sinLeer: 3,
  }
  const api = { novedades: jest.fn(async () => lista) }
  const [buzon] = await cargarNotificaciones(
    { id: "cliente", rol: "cliente" } as UsuarioPublico,
    pedir,
    api,
    seguimiento,
  )
  expect(buzon!.entrenamiento).toEqual(lista)
  expect(api.novedades).toHaveBeenCalledTimes(1)
  expect(buzon!.seguimiento.sinLeer).toBe(1)
})

it("el cliente consulta solo sus avisos sin enumerar otras cuentas", async () => {
  const cuenta = { id: "cliente", nombre: "Lucía", apellidos: "Pérez", rol: "cliente" }
  const buzones = await cargarNotificaciones(
    cuenta as UsuarioPublico,
    pedir,
    entrenamiento,
    seguimiento,
  )
  expect(listarUsuarios).not.toHaveBeenCalled()
  expect(entrenamiento.novedades).toHaveBeenCalledWith("cliente", 0, undefined)
  expect(seguimiento.avisos).toHaveBeenCalledWith("cliente", undefined)
  expect(buzones[0]).toMatchObject({ id: "cliente", nombre: "Lucía Pérez" })
})

it("el entrenador incluye clientes posteriores a la primera página y sus nombres completos", async () => {
  const clientes = Array.from({ length: 101 }, (_, i) => ({
    id: String(i),
    nombre: "Lucía",
    apellidos: `Pérez ${i}`,
    rol: "cliente" as const,
    email: `${i}@prueba.local`,
    estado: "activo" as const,
  }))
  jest.mocked(listarUsuarios).mockImplementation(async (_pedir, filtros) => ({
    usuarios: clientes.slice(filtros.desde, filtros.desde + filtros.limite),
    total: clientes.length,
  }))
  const buzones = await cargarNotificaciones(
    { rol: "entrenador" } as UsuarioPublico,
    pedir,
    entrenamiento,
    seguimiento,
  )
  expect(listarUsuarios).toHaveBeenLastCalledWith(
    pedir,
    {
      rol: "cliente",
      limite: 100,
      desde: 100,
    },
    undefined,
  )
  expect(buzones).toHaveLength(101)
  expect(buzones[100]).toMatchObject({ id: "100", nombre: "Lucía Pérez 100" })
  expect(entrenamiento.novedades).toHaveBeenCalledWith("100", 0, undefined)
  expect(
    buzones.reduce((total, b) => total + b.entrenamiento.sinLeer + b.seguimiento.sinLeer, 0),
  ).toBe(303)
})

it("un fallo no se presenta como una bandeja vacía", async () => {
  seguimiento.avisos.mockRejectedValueOnce(new Error("Sin red"))
  await expect(
    cargarNotificaciones(
      { id: "cliente", rol: "cliente" } as UsuarioPublico,
      pedir,
      entrenamiento,
      seguimiento,
    ),
  ).rejects.toThrow("Sin red")
})

it("deja de recorrer la cartera al abandonar la consulta, antes de abrir el siguiente lote", async () => {
  const controlador = new AbortController()
  const clientes = Array.from({ length: 8 }, (_, i) => ({
    id: String(i),
    nombre: "Lara",
    apellidos: "García",
    rol: "cliente" as const,
    email: `${i}@prueba.local`,
    estado: "activo" as const,
  }))
  jest.mocked(listarUsuarios).mockResolvedValue({ usuarios: clientes, total: clientes.length })
  const api = {
    novedades: jest.fn(async () => {
      controlador.abort()
      return { novedades: [], total: 0, sinLeer: 0 }
    }),
  }
  await expect(
    cargarNotificaciones(
      { rol: "entrenador" } as UsuarioPublico,
      pedir,
      api,
      seguimiento,
      controlador.signal,
    ),
  ).rejects.toThrow("Consulta cancelada")
  expect(api.novedades).toHaveBeenCalledTimes(4)
})

it("el entrenador no consulta a los clientes dados de baja pero sigue paginando la cartera", async () => {
  const clientes = Array.from({ length: 103 }, (_, i) => ({
    id: String(i),
    nombre: "Lucía",
    apellidos: `Pérez ${i}`,
    rol: "cliente" as const,
    email: `${i}@prueba.local`,
    estado: i % 2 === 0 ? ("desactivado" as const) : ("activo" as const),
  }))
  jest.mocked(listarUsuarios).mockImplementation(async (_pedir, filtros) => ({
    usuarios: clientes.slice(filtros.desde, filtros.desde + filtros.limite),
    total: clientes.length,
  }))
  const api = { novedades: jest.fn(async () => ({ novedades: [], total: 0, sinLeer: 0 })) }
  const avisos = { avisos: jest.fn(async () => ({ avisos: [], sinLeer: 0 })) }
  const buzones = await cargarNotificaciones(
    { rol: "entrenador" } as UsuarioPublico,
    pedir,
    api,
    avisos,
  )
  expect(listarUsuarios).toHaveBeenLastCalledWith(
    pedir,
    {
      rol: "cliente",
      limite: 100,
      desde: 100,
    },
    undefined,
  )
  expect(buzones).toHaveLength(51)
  expect(buzones.every((buzon) => Number(buzon.id) % 2 === 1)).toBe(true)
  expect(api.novedades).toHaveBeenCalledTimes(51)
  expect(avisos.avisos).toHaveBeenCalledTimes(51)
})

const entrenador = { rol: "entrenador" } as UsuarioPublico

it("pide un lote por cursor y no descarga la cartera ni fichas privadas", async () => {
  const uno = { id: "1", nombre: "Ana" }
  const dos = { id: "2", nombre: "Cristina" }
  const peticion = jest
    .fn()
    .mockResolvedValueOnce({ clientes: [uno], siguiente: "1" })
    .mockResolvedValueOnce({ clientes: [dos], siguiente: null })
  const buzon = await cargarNotificaciones(entrenador, peticion, entrenamiento, seguimiento)
  expect(buzon).toEqual([uno, dos])
  expect(peticion.mock.calls.map(([ruta]) => ruta)).toEqual([
    "/notificaciones/entrenador",
    "/notificaciones/entrenador?despues=1",
  ])
  expect(listarUsuarios).not.toHaveBeenCalled()
  expect(entrenamiento.novedades).not.toHaveBeenCalled()
  expect(seguimiento.avisos).not.toHaveBeenCalled()
})

it("no reintenta por la API histórica un permiso denegado ni una página incompleta", async () => {
  const peticion = jest
    .fn()
    .mockRejectedValueOnce(new ErrorDelServidor(403))
    .mockResolvedValueOnce({ clientes: [{ id: "1" }], siguiente: "1" })
    .mockRejectedValueOnce(new ErrorDelServidor(404))
  await expect(
    cargarNotificaciones(entrenador, peticion, entrenamiento, seguimiento),
  ).rejects.toThrow("403")
  await expect(
    cargarNotificaciones(entrenador, peticion, entrenamiento, seguimiento),
  ).rejects.toThrow("404")
  expect(listarUsuarios).not.toHaveBeenCalled()
})

it("rechaza páginas repetidas sin dejar un bucle activo", async () => {
  const peticion = jest
    .fn()
    .mockResolvedValueOnce({ clientes: [{ id: "1" }], siguiente: "1" })
    .mockResolvedValueOnce({ clientes: [{ id: "1" }], siguiente: "1" })
    .mockResolvedValueOnce({ clientes: [], siguiente: null })
  await expect(
    cargarNotificaciones(entrenador, peticion, entrenamiento, seguimiento),
  ).rejects.toThrow()
  expect(peticion).toHaveBeenCalledTimes(2)
})

it("rechaza reservas de otro cliente aunque la respuesta sea válida para el contrato", async () => {
  const peticion = jest
    .fn()
    .mockResolvedValue({ avisos: [{ clienteId: "otro" }], total: 1, sinLeer: 1 })
  await expect(
    cargarNotificaciones(
      { rol: "cliente", id: "yo" } as UsuarioPublico,
      peticion,
      entrenamiento,
      seguimiento,
    ),
  ).rejects.toThrow()
})

it.each(["nutricionista", "empleado"] as const)("no pide notificaciones del %s", async (rol) => {
  const peticion = jest.fn()
  expect(
    await cargarNotificaciones({ rol } as UsuarioPublico, peticion, entrenamiento, seguimiento),
  ).toEqual([])
  expect(peticion).not.toHaveBeenCalled()
})

it("prefiere el resumen por cursor y rechaza mezclarlo con otro formato en mitad de la carga", async () => {
  const signal = new AbortController().signal
  const peticion = jest
    .fn()
    .mockResolvedValueOnce({ resumen: true, clientes: [{ id: "1" }], siguiente: "1" })
    .mockResolvedValueOnce({ clientes: [{ id: "2" }], siguiente: null })
  await expect(
    cargarNotificaciones(entrenador, peticion, entrenamiento, seguimiento, signal),
  ).rejects.toThrow()
  expect(peticion).toHaveBeenCalledTimes(2)
  expect(peticion.mock.calls.map((c) => c[2])).toEqual(
    Array(2).fill({ signal, headers: { Prefer: "resumen-avisos" } }),
  )
  expect(listarUsuarios).not.toHaveBeenCalled()
})

it("propaga la cancelación al entrenamiento y al seguimiento del propio cliente", async () => {
  const signal = new AbortController().signal
  const propia = { id: "cliente", rol: "cliente" } as UsuarioPublico
  await cargarNotificaciones(propia, pedir, entrenamiento, seguimiento, signal)
  expect(entrenamiento.novedades).toHaveBeenCalledWith(propia.id, 0, signal)
  expect(seguimiento.avisos).toHaveBeenCalledWith(propia.id, signal)
})

it.each(["entrenamiento", "seguimiento"])(
  "no presenta avisos de %s de una cuenta distinta",
  async (canal) => {
    const api = {
      novedades: jest.fn().mockResolvedValue({
        novedades: canal === "entrenamiento" ? [{ clienteId: "otro" }] : [],
        total: 1,
        sinLeer: 1,
      }),
    }
    const avisos = {
      avisos: jest.fn().mockResolvedValue({
        avisos: canal === "seguimiento" ? [{ clienteId: "otro" }] : [],
        sinLeer: 1,
      }),
    }
    await expect(
      cargarNotificaciones({ rol: "cliente", id: "cliente" } as UsuarioPublico, pedir, api, avisos),
    ).rejects.toThrow()
  },
)
