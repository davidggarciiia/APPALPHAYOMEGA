import {
  ErrorDeRed,
  listarUsuarios,
  leerUsuario,
  leerAsignaciones,
  listarMisClientes,
  crearUsuario,
  guardarUsuario,
  corregirCorreo,
  prepararWhatsApp,
  reenviarActivacion,
  desactivarUsuario,
  reactivarUsuario,
  asignarCliente,
  retirarCliente,
} from "./api"
import { crearPeticionAutenticada, type PeticionAutenticada } from "./peticion-autenticada"

jest.mock("./direccion-api", () => ({ direccionDeLaApi: () => "http://localhost:3000" }))
const fetchMock = jest.spyOn(globalThis, "fetch")
afterEach(() => fetchMock.mockReset())
const ficha = {
  id: "cliente",
  email: "demo@prueba.local",
  nombre: "Lara",
  apellidos: null,
  rol: "cliente",
  estado: "activo",
  telefono: null,
  fechaNacimiento: null,
  creadoEn: "2026-10-01T10:00:00.000Z",
  tieneContrasena: true,
}
const lecturas: Array<[string, (pedir: PeticionAutenticada) => Promise<unknown>, unknown]> = [
  [
    "cartera",
    (pedir) => listarUsuarios(pedir, { limite: 100, desde: 0 }),
    { usuarios: [], total: 0 },
  ],
  ["ficha", (pedir) => leerUsuario(pedir, "cliente"), ficha],
  [
    "asignaciones",
    (pedir) => leerAsignaciones(pedir, "nutri"),
    { nutricionistaId: "nutri", clienteIds: [] },
  ],
  ["mis clientes", listarMisClientes, { usuarios: [], total: 0 }],
]
it.each(lecturas)(
  "renueva una lectura de %s con acceso caducado",
  async (_nombre, consultar, respuesta) => {
    let token = "viejo"
    const renovar = jest.fn(async () => (token = "nuevo"))
    const pedir = crearPeticionAutenticada(() => token, { renovar, epoca: () => 0 })
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(respuesta)))
    await expect(consultar(pedir)).resolves.toEqual(respuesta)
    expect(renovar).toHaveBeenCalledTimes(1)
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get("Authorization")).toBe(
      "Bearer nuevo",
    )
  },
)
const escrituras: Array<[string, (pedir: PeticionAutenticada) => Promise<unknown>]> = [
  [
    "alta",
    (pedir) => crearUsuario(pedir, { nombre: "Lara", email: "demo@prueba.local", rol: "cliente" }),
  ],
  ["contacto", (pedir) => guardarUsuario(pedir, "cliente", { nombre: "Lara" })],
  ["correo", (pedir) => corregirCorreo(pedir, "cliente", "demo@prueba.local")],
  ["activación", (pedir) => reenviarActivacion(pedir, "cliente")],
  ["enlace manual", (pedir) => prepararWhatsApp(pedir, ficha.id, ficha.email)],
  ["baja", (pedir) => desactivarUsuario(pedir, "cliente")],
  ["reactivación", (pedir) => reactivarUsuario(pedir, "cliente")],
  ["asignar", (pedir) => asignarCliente(pedir, "nutri", "cliente")],
  ["retirar", (pedir) => retirarCliente(pedir, "nutri", "cliente")],
]
it.each(escrituras)(
  "renueva %s y exige confirmar la escritura sin repetirla",
  async (_nombre, escribir) => {
    let token = "viejo"
    const renovar = jest.fn(async () => (token = "nuevo"))
    const pedir = crearPeticionAutenticada(() => token, { renovar, epoca: () => 0 })
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))
    await expect(escribir(pedir)).rejects.toThrow(/reintenta/i)
    expect(renovar).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  },
)

describe("enlace manual de activación", () => {
  const token = "10000000-0000-4000-8000-000000000001." + "a".repeat(43)
  const enlace = `https://cuentas.example.test/activar?token=${token}`
  const pedir = crearPeticionAutenticada(() => "sesion")

  it("comprueba el correo por POST y recibe un único enlace HTTPS", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ enlace })))
    await expect(prepararWhatsApp(pedir, ficha.id, ficha.email)).resolves.toEqual({ enlace })
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3000/usuarios/cliente/activacion-whatsapp",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ email: ficha.email }) }),
    )
  })

  it.each([
    enlace.replace("https:", "http:"),
    enlace.replace("https://", "https://usuario@"),
    enlace + "&token=otro",
    enlace + "#otro",
    enlace.replace(token, ""),
  ])("rechaza una respuesta insegura o ambigua %#", async (incorrecto) => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ enlace: incorrecto })))
    await expect(prepararWhatsApp(pedir, ficha.id, ficha.email)).rejects.toThrow()
  })
})

describe("plazo de las operaciones de activación", () => {
  afterEach(() => {
    jest.useRealTimers()
  })
  const pruebas: Array<[string, number, (pid: PeticionAutenticada) => Promise<unknown>]> = [
    [
      "alta con correo",
      25_000,
      (pid) => crearUsuario(pid, { nombre: "Lara", email: ficha.email, rol: "cliente" }),
    ],
    ["reenvío con correo", 25_000, (pid) => reenviarActivacion(pid, ficha.id, ficha.email)],
    ["enlace sin proveedor", 10_000, (pid) => prepararWhatsApp(pid, ficha.id, ficha.email)],
    ["lectura normal", 10_000, (pid) => leerUsuario(pid, ficha.id)],
  ]
  it.each(pruebas)(
    "%s espera hasta %i ms sin repetir la petición",
    async (_caso, limite, ejecutar) => {
      jest.useFakeTimers()
      fetchMock.mockImplementationOnce(
        (_url, opciones) =>
          new Promise((_resolve, reject) => {
            opciones?.signal?.addEventListener("abort", () => reject(new Error("Tiempo agotado")))
          }),
      )
      const pedir = crearPeticionAutenticada(() => "sesion")
      const resultado = expect(ejecutar(pedir)).rejects.toBeInstanceOf(ErrorDeRed)
      await jest.advanceTimersByTimeAsync(limite - 1)
      expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false)
      await jest.advanceTimersByTimeAsync(1)
      await resultado
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(jest.getTimerCount()).toBe(0)
    },
  )
})
