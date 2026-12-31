import type { EstadoLead, Lead, ListadoLeads } from "@alpha-omega/shared"

import { ErrorDelServidor } from "../lib/http"
import { crearPeticionAutenticada } from "../lib/peticion-autenticada"
import { crearApiLeads } from "./api"
import { cursor, incorporar, poner, quitar, SIN_LEADS } from "./modelo"
import { enlaceWhatsApp, nombreDeOrigen, primerNombre, saludo, telefonoLegible } from "./textos"

jest.mock("../lib/direccion-api", () => ({ direccionDeLaApi: () => "http://api.test" }))

/** `dia` hace también de orden de entrada: un número mayor entró después. */
const lead = (dia: number, estado: EstadoLead = "nuevo"): Lead => ({
  id: `10000000-0000-4000-8000-0000000000${String(dia).padStart(2, "0")}`,
  nombre: `Persona ${dia}`,
  telefono: "+34612345678",
  intereses: ["prueba"],
  nivel: null,
  edad: null,
  origen: null,
  campana: null,
  estado,
  nota: null,
  creadoEn: `2026-12-${String(dia).padStart(2, "0")}T10:00:00.000Z`,
  contactadoEn: null,
})
const pagina = (leads: Lead[], hayMas = false): ListadoLeads => ({
  leads,
  hayMas,
  recuento: { nuevo: 5, contactado: 2, cliente: 0, descartado: 0 },
})
const dias = (leads: Lead[]): number[] => leads.map((l) => Number(l.creadoEn.slice(8, 10)))

describe("listas de leads", () => {
  it("mueve la cuenta de un estado a otro y conserva el orden de entrada", () => {
    const datos = incorporar(SIN_LEADS, "nuevo", pagina([lead(9), lead(8), lead(7)]))
    const movidos = poner(datos, { ...lead(8), estado: "contactado" })
    expect(dias(movidos.leads)).toEqual([9, 8, 7])
    expect(movidos.recuento).toMatchObject({ nuevo: 4, contactado: 3 })
    expect(poner(movidos, { ...lead(8), nota: "x" }).recuento).toMatchObject({ nuevo: 5 })
    expect(quitar(datos, lead(9).id)).toMatchObject({ recuento: { nuevo: 4 } })
  })

  it("sigue leyendo por donde iba aunque el último cambie de estado o llegue uno más antiguo", () => {
    let datos = incorporar(SIN_LEADS, "nuevo", pagina([lead(9), lead(8), lead(7)], true))
    expect(cursor(datos, "nuevo")).toEqual(lead(7))
    datos = poner(datos, { ...lead(7), estado: "contactado" })
    expect(cursor(datos, "nuevo")).toEqual(lead(8))
    // Vuelve de Descartados uno del día 2: los días 3 a 6 siguen sin leer.
    datos = poner(datos, lead(2))
    expect(cursor(datos, "nuevo")).toEqual(lead(8))
    datos = incorporar(datos, "nuevo", pagina([lead(6), lead(5)], true), lead(8))
    expect(dias(datos.leads.filter((l) => l.estado === "nuevo"))).toEqual([9, 8, 6, 5, 2])
    expect(cursor(datos, "nuevo")).toEqual(lead(5))
  })

  it("al refrescar retira lo que ya no está y no olvida las páginas leídas más atrás", () => {
    let datos = incorporar(SIN_LEADS, "nuevo", pagina([lead(9), lead(8), lead(7)], true))
    datos = incorporar(datos, "nuevo", pagina([lead(6), lead(5)]), lead(7))
    datos = incorporar(datos, "nuevo", pagina([lead(10), lead(9), lead(7)], true))
    expect(dias(datos.leads)).toEqual([10, 9, 7, 6, 5])
    expect(datos.tramos.nuevo).toMatchObject({ hayMas: false })
  })

  it("una página vacía no promete más", () => {
    expect(incorporar(SIN_LEADS, "nuevo", pagina([], true)).tramos.nuevo).toEqual({
      hayMas: false,
      ultimo: undefined,
    })
  })
})

describe("mensaje de WhatsApp", () => {
  it("saluda por el nombre, cita lo que interesa y firma", () => {
    expect(saludo({ nombre: "lara gómez", intereses: ["prueba"] })).toBe(
      "¡Hola, Lara! Gracias por escribirnos. Hemos visto que tienes interés en la clase de prueba. " +
        "¿Qué día te viene bien pasarte?\n\nAlpha & Omega Training",
    )
    expect(
      saludo({ nombre: "Luis", intereses: ["personal", "readaptacion", "nutricion"] }),
    ).toContain("en el entrenamiento personal, la readaptación y la nutrición. ¿Cuándo")
  })

  it("codifica el mensaje y quita el + del teléfono", () => {
    const enlace = new URL(
      enlaceWhatsApp({ nombre: "Ana & Co", intereses: ["boxeo"], telefono: "+34612345678" }),
    )
    expect(enlace.origin + enlace.pathname).toBe("https://wa.me/34612345678")
    expect([...enlace.searchParams.keys()]).toEqual(["text"])
    expect(enlace.searchParams.get("text")).toMatch(/^¡Hola, Ana!.*\n\nAlpha & Omega Training$/s)
  })

  it("traduce el origen conocido y respeta el resto", () => {
    expect(["ig", "Instagram", "cartel"].map(nombreDeOrigen)).toEqual([
      "Instagram",
      "Instagram",
      "cartel",
    ])
    expect(telefonoLegible("+34612345678")).toBe("+34 612 345 678")
    expect(telefonoLegible("+447911123456")).toBe("+447911123456")
    expect(primerNombre({ nombre: "  Íñigo  Sáez " })).toBe("Íñigo")
  })
})

describe("api de leads", () => {
  const responder = (status: number, cuerpo: unknown = null): Response =>
    ({ status, ok: status < 300, json: () => Promise.resolve(cuerpo) }) as Response
  const autenticada = () => {
    let token = "viejo"
    return crearPeticionAutenticada(() => token, {
      renovar: () => {
        token = "nuevo"
        return Promise.resolve(token)
      },
      epoca: () => 1,
    })
  }
  afterEach(() => jest.restoreAllMocks())

  it("con el acceso caducado repite el cambio sin pedírselo al entrenador", async () => {
    const red = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(responder(401))
      .mockResolvedValueOnce(responder(200, { ...lead(1), estado: "contactado" }))
    await expect(
      crearApiLeads(autenticada()).actualizar(lead(1).id, { estado: "contactado" }),
    ).resolves.toMatchObject({ estado: "contactado" })
    expect(red).toHaveBeenCalledTimes(2)
    expect(red).toHaveBeenLastCalledWith(
      `http://api.test/leads/${lead(1).id}`,
      expect.objectContaining({ method: "PATCH", body: '{"estado":"contactado"}' }),
    )
  })

  it("da por borrado lo que ya no existía y avisa de los demás fallos", async () => {
    jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(responder(204))
      .mockResolvedValueOnce(responder(404))
      .mockResolvedValueOnce(responder(500))
    const api = crearApiLeads(autenticada())
    await expect(api.borrar(lead(1).id)).resolves.toBeUndefined()
    await expect(api.borrar(lead(1).id)).resolves.toBeUndefined()
    await expect(api.borrar(lead(1).id)).rejects.toBeInstanceOf(ErrorDelServidor)
  })

  it("solo manda en la dirección el estado y el identificador", async () => {
    const pedir = jest.fn().mockResolvedValue(pagina([]))
    const api = crearApiLeads(pedir)
    await api.listar({})
    await api.listar({ estado: "nuevo", despuesDe: lead(1).id })
    expect(pedir.mock.calls.map(([ruta]) => ruta)).toEqual([
      "/leads",
      `/leads?estado=nuevo&despuesDe=${lead(1).id}`,
    ])
  })
})
