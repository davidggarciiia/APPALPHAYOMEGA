import { z } from "zod"
import { crearPeticionAutenticada } from "./peticion-autenticada"
import { ErrorDeRed, ErrorDeSesion } from "./http"

jest.mock("./direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
const respuesta = (): Response => new Response(JSON.stringify({ ok: true }))
const esquema = z.object({ ok: z.boolean() })

describe("Renovación coordinada de peticiones", () => {
  const fetchMock = jest.spyOn(globalThis, "fetch")
  afterEach(() => fetchMock.mockReset())
  it("renueva una sola vez para dos 401 concurrentes y reintenta con el mismo cuerpo", async () => {
    let token = "viejo"
    const renovar = jest.fn(async () => {
      token = "nuevo"
      return token
    })
    fetchMock.mockImplementation(async (_ruta, opciones) =>
      new Headers(opciones?.headers).get("Authorization") === "Bearer viejo"
        ? new Response(null, { status: 401 })
        : respuesta(),
    )
    const pedir = crearPeticionAutenticada(() => token, { renovar, epoca: () => 0 })
    const body = JSON.stringify({ operacionId: "10000000-0000-4000-8000-000000000000", valor: 3 })
    await Promise.all([pedir("/uno", esquema), pedir("/dos", esquema, { method: "POST", body })])
    expect(renovar).toHaveBeenCalledTimes(1)
    expect(
      fetchMock.mock.calls
        .filter(([ruta]) => String(ruta).endsWith("/dos"))
        .map(([, opciones]) => opciones?.body),
    ).toEqual([body, body])
  })
  it("no repite automáticamente una mutación sin operación estable", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    const renovar = jest.fn(async () => "nuevo")
    const pedir = crearPeticionAutenticada(() => "viejo", { renovar, epoca: () => 0 })
    await expect(pedir("/ejercicios", esquema, { method: "POST", body: "{}" })).rejects.toThrow(
      /reintenta/i,
    )
    expect(renovar).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it("una salida durante la renovación impide reintentar y entregar la respuesta anterior", async () => {
    let epoca = 0
    let completar: (token: string) => void = () => undefined
    let avisar: () => void = () => undefined
    const dentro = new Promise<void>((resolve) => {
      avisar = resolve
    })
    const renovar = jest.fn(() => {
      avisar()
      return new Promise<string>((resolve) => {
        completar = resolve
      })
    })
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
    const pedir = crearPeticionAutenticada(() => "viejo", { renovar, epoca: () => epoca })
    const resultado = pedir("/sesiones", esquema)
    const rechazo = expect(resultado).rejects.toBeInstanceOf(ErrorDeSesion)
    await dentro
    epoca++
    completar("nuevo")
    await rechazo
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it("una petición cancelada antes de empezar no consulta el acceso ni inicia una renovación", async () => {
    const control = new AbortController()
    control.abort()
    const renovar = jest.fn(async () => "nuevo")
    const leer = jest.fn(() => null)
    const pedir = crearPeticionAutenticada(leer, { renovar, epoca: () => 0 })
    await expect(pedir("/ejercicios", esquema, { signal: control.signal })).rejects.toBeInstanceOf(
      ErrorDeRed,
    )
    expect(renovar).not.toHaveBeenCalled()
    expect(leer).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("una pantalla cancelada deja de esperar sin interrumpir la renovación que otra está usando", async () => {
    const control = new AbortController()
    let terminar = (_: string): void => undefined
    const renovar = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          terminar = resolve
        }),
    )
    const revocada = jest.fn(async () => undefined)
    fetchMock.mockResolvedValue(respuesta())
    const pedir = crearPeticionAutenticada(() => null, { renovar, epoca: () => 0, revocada })
    let abandonada = false
    const a = pedir("/primera", esquema, { signal: control.signal }).catch((error: unknown) => {
      abandonada = true
      return error
    })
    const b = pedir("/segunda", esquema)
    control.abort()
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    const inmediata = abandonada
    terminar("nuevo")
    expect(await a).toBeInstanceOf(ErrorDeRed)
    await expect(b).resolves.toEqual({ ok: true })
    expect(inmediata).toBe(true)
    expect(renovar).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(revocada).not.toHaveBeenCalled()
  })

  it("no renueva la sesión si el navegador entrega un 401 después de una cancelación", async () => {
    const controlador = new AbortController()
    const renovar = jest.fn(async () => "nuevo")
    fetchMock.mockImplementationOnce(async () => {
      controlador.abort()
      return new Response(null, { status: 401 })
    })
    const pedir = crearPeticionAutenticada(() => "anterior", { renovar, epoca: () => 0 })
    await expect(
      pedir("/cancelada", esquema, { signal: controlador.signal }),
    ).rejects.toBeInstanceOf(ErrorDeRed)
    expect(renovar).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("no entrega una lectura tardía si el entorno ya había recibido el cuerpo al cancelar", async () => {
    const controlador = new AbortController()
    fetchMock.mockImplementationOnce(async () => {
      controlador.abort()
      return respuesta()
    })
    const pedir = crearPeticionAutenticada(() => "activo")
    await expect(
      pedir("/cancelada", esquema, { signal: controlador.signal }),
    ).rejects.toBeInstanceOf(ErrorDeRed)
  })
})
