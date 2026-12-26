import { jest } from "@jest/globals"
import { CrearEjercicioSchema } from "@alpha-omega/shared"
import { ErrorDelServidor } from "../lib/http"
import { ejercicioDePrueba } from "./pruebas/catalogo-en-memoria"
import { crearApiDeCatalogo, ErrorDeNombreDuplicado } from "./api"
import { crearPeticionAutenticada } from "../lib/peticion-autenticada"

jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))

describe("Catálogo conectado a HTTP", () => {
  const fetchMock = jest.spyOn(globalThis, "fetch")
  afterEach(() => {
    fetchMock.mockReset()
  })
  const api = crearApiDeCatalogo(crearPeticionAutenticada(() => "token-vigente"))

  it("serializa los filtros y valida el listado que llega de la API", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ejercicios: [], total: 0 })))
    await expect(api.buscar({ buscar: "press & remo", grupo: "pecho" })).resolves.toEqual({
      ejercicios: [],
      total: 0,
    })
    const [url, opciones] = fetchMock.mock.calls[0]!
    expect(String(url)).toContain("buscar=press+%26+remo")
    expect(new Headers(opciones?.headers).get("Authorization")).toBe("Bearer token-vigente")
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ ejercicios: [], total: "incorrecto" })),
    )
    await expect(api.buscar({})).rejects.toThrow()
  })

  it("traduce el nombre duplicado y mantiene el resto de los fallos", async () => {
    const datos = CrearEjercicioSchema.parse({
      nombre: "Remo",
      grupoPrincipal: "espalda",
      gruposSecundarios: [],
      instrucciones: "Controla el recorrido",
    })
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ statusCode: 409, codigo: "nombre_duplicado", message: "Duplicado" }),
        { status: 409 },
      ),
    )
    await expect(api.crear(datos)).rejects.toBeInstanceOf(ErrorDeNombreDuplicado)
    fetchMock.mockRejectedValueOnce(new TypeError("Sin conexión"))
    await expect(
      api.editar("11111111-1111-4111-8111-111111111111", datos),
    ).rejects.not.toBeInstanceOf(ErrorDeNombreDuplicado)
  })
})

describe("Catálogo por páginas y lotes", () => {
  const remo = ejercicioDePrueba("cd965fe7-1558-478a-a8ff-ad0123456789", "Remo", "espalda")
  const fondos = ejercicioDePrueba("cd965fe7-1558-478a-a8ff-ad0123456790", "Fondos", "pecho")
  const { id, nombre, grupoPrincipal, gruposSecundarios, estado } = remo
  const fila = { id, nombre, grupoPrincipal, gruposSecundarios, estado }

  it("solicita solo los frecuentes del entrenador actual y admite el servidor sin esta ruta", async () => {
    const control = new AbortController()
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema, opciones) => {
      rutas.push(ruta)
      expect(opciones?.signal).toBe(control.signal)
      if (rutas.length > 1) throw new ErrorDelServidor(404)
      return esquema.parse({ ejercicios: [fila], total: 1 })
    })
    await expect(api.frecuentes!(control.signal)).resolves.toEqual({ ejercicios: [fila], total: 1 })
    expect(rutas).toEqual(["/ejercicios/indice/frecuentes"])
    await expect(api.frecuentes!(control.signal)).resolves.toBeNull()
  })

  it("consulta un índice pequeño y pasa la cancelación al listado y al detalle", async () => {
    const control = new AbortController()
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema, opciones) => {
      rutas.push(ruta)
      expect(opciones?.signal).toBe(control.signal)
      return esquema.parse(ruta.includes("/indice/") ? { ejercicios: [fila], total: 1388 } : remo)
    })
    await expect(
      api.indice!(
        { buscar: "remo", grupoPrincipal: "espalda", desplazamiento: 50 },
        control.signal,
      ),
    ).resolves.toEqual({ ejercicios: [fila], total: 1388 })
    expect(rutas[0]).toContain("ejercicios/indice/pagina?")
    expect(rutas[0]).toContain("desplazamiento=50")
    expect(rutas[0]).toContain("grupoPrincipal=espalda")
    await expect(api.leer(id, control.signal)).resolves.toEqual(remo)
    expect(rutas[1]).toBe("/ejercicios/" + id)
  })
  it("si la ruta aún no existe mantiene los mismos filtros y solo la prueba una vez", async () => {
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema) => {
      rutas.push(ruta)
      if (ruta.includes("/indice/")) throw new ErrorDelServidor(404)
      return esquema.parse({ ejercicios: [remo], total: 1 })
    })
    const filtros = { buscar: "remo" }
    await expect(api.indice!(filtros)).resolves.toEqual({ ejercicios: [remo], total: 1 })
    await api.indice!(filtros)
    expect(rutas).toHaveLength(3)
    expect(rutas[1]).toBe(rutas[0]!.replace("/indice/pagina", ""))
    expect(rutas[2]).toBe(rutas[1])
  })
  it.each([401, 403, 429, 502])(
    "no cambia de API al recibir un %i en lista o lote",
    async (codigo) => {
      const rutas: string[] = []
      const api = crearApiDeCatalogo(async (ruta) => {
        rutas.push(ruta)
        throw new ErrorDelServidor(codigo)
      })
      await expect(api.indice!({})).rejects.toMatchObject({ codigo })
      await expect(api.lote!([id])).rejects.toMatchObject({ codigo })
      await expect(api.frecuentes!(new AbortController().signal)).rejects.toMatchObject({ codigo })
      expect(rutas).toHaveLength(3)
    },
  )
  it("cancelar una página no desactiva el índice", async () => {
    const control = new AbortController()
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema) => {
      rutas.push(ruta)
      if (rutas.length === 1) {
        control.abort()
        throw new ErrorDelServidor(404)
      }
      return esquema.parse({ ejercicios: [fila], total: 1 })
    })
    await expect(api.indice!({}, control.signal)).rejects.toMatchObject({ codigo: 404 })
    await api.indice!({})
    expect(rutas).toHaveLength(2)
    expect(rutas[1]).toContain("/indice/pagina")
  })
  it("valida duplicados antes de enviar y comprueba la identidad y orden de las fichas", async () => {
    const rutas: string[] = []
    const api = crearApiDeCatalogo(async (ruta, esquema) => {
      rutas.push(ruta)
      return esquema.parse({ ejercicios: [remo, fondos], total: 2 })
    })
    await expect(api.lote!([id, id])).rejects.toThrow()
    await expect(api.lote!([])).rejects.toThrow()
    expect(rutas).toEqual([])
    await expect(api.lote!([id, fondos.id])).resolves.toEqual([remo, fondos])
    expect(rutas[0]).toBe("/ejercicios/fichas/lote?ids=" + id + "%2C" + fondos.id)
    await expect(api.lote!([fondos.id, id])).rejects.toThrow("no corresponden")
    await expect(api.lote!([id])).rejects.toThrow("no corresponden")
  })
  it("un lote inexistente permite leer una a una por compatibilidad", async () => {
    const api = crearApiDeCatalogo(async () => {
      throw new ErrorDelServidor(404)
    })
    await expect(api.lote!([id])).resolves.toBeNull()
  })
})
