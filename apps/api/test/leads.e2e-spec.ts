import { randomUUID } from "node:crypto"
import { inspect } from "node:util"
import request from "supertest"
import {
  ErrorDeApiSchema,
  LEADS_POR_PAGINA,
  LeadSchema,
  ListadoLeadsSchema,
  type EstadoLead,
  type ListadoLeads,
} from "@alpha-omega/shared"

import { LeadsService } from "../src/leads/leads.service.js"
import { ENVIOS_POR_ORIGEN } from "../src/leads/limitador-envios.service.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Leads del formulario público", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  let numeroDeIp = 0
  const proxies = process.env.API_PROXIES_CONFIABLES

  beforeAll(async () => {
    // Cada envío declara su dirección como lo haría el proxy de producción.
    process.env.API_PROXIES_CONFIABLES = "127.0.0.1/32,::1/128"
    entorno = await entornoEntrenamiento("leads")
  })
  beforeEach(async () => {
    await entorno.prisma.lead.deleteMany()
  })
  afterAll(async () => {
    if (proxies === undefined) delete process.env.API_PROXIES_CONFIABLES
    else process.env.API_PROXIES_CONFIABLES = proxies
    await entorno?.prisma.lead.deleteMany()
    await entorno?.cerrar()
  })

  const http = () => request(entorno.app.getHttpServer())
  const como = (rol = "entrenador") => entorno.como(rol)
  const otraIp = () => `203.0.113.${String(++numeroDeIp)}`
  const datos = (cambios: Record<string, unknown> = {}) => ({
    operacionId: randomUUID(),
    nombre: "Zutana Inventada",
    telefono: "600 000 001",
    intereses: ["prueba"],
    ...cambios,
  })
  const enviar = (cuerpo: object, ip = otraIp()) =>
    http().post("/leads").set("X-Forwarded-For", ip).send(cuerpo)
  const filas = () => entorno.prisma.lead.findMany({ orderBy: { creadoEn: "asc" } })
  const unica = async () => {
    const todas = await filas()
    expect(todas).toHaveLength(1)
    return todas[0]!
  }
  const cambiar = (id: string, cuerpo: object) =>
    http().patch(`/leads/${id}`).set(como()).send(cuerpo)
  async function listar(consulta = ""): Promise<ListadoLeads> {
    const respuesta = await http().get(`/leads${consulta}`).set(como()).expect(200)
    return ListadoLeadsSchema.parse(respuesta.body)
  }

  /** Espera a que otra conexión de esta base esté parada en un bloqueo. */
  async function esperarBloqueo(): Promise<void> {
    for (let intento = 0; intento < 100; intento++) {
      const [fila] = await entorno.prisma.$queryRaw<Array<{ parada: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity
          WHERE datname = current_database() AND wait_event_type = 'Lock'
        ) AS parada`
      if (fila?.parada) return
      await new Promise((listo) => setTimeout(listo, 20))
    }
    throw new Error("El segundo envío no llegó a esperar al primero")
  }

  it("cualquiera envía; solo el entrenador consulta, cambia y borra", async () => {
    await enviar(datos()).expect(201, {})
    const { id } = await unica()
    const rutas = [
      () => http().get("/leads"),
      () => http().patch(`/leads/${id}`).send({ estado: "contactado" }),
      () => http().delete(`/leads/${id}`),
    ]
    for (const ruta of rutas) {
      await ruta().expect(401)
      for (const rol of ["cliente", "nutricionista", "empleado"])
        await ruta().set(como(rol)).expect(403)
    }
    expect(await unica()).toMatchObject({ id, estado: "nuevo" })
  })

  it("guarda el teléfono en formato internacional y sin intereses repetidos", async () => {
    await enviar(
      datos({
        intereses: ["boxeo", "prueba", "boxeo"],
        nivel: "principiante",
        edad: 30,
        origen: "instagram",
        campana: "enero",
      }),
    ).expect(201, {})
    const { leads, hayMas, recuento } = await listar()
    expect(leads).toEqual([
      {
        id: expect.any(String),
        nombre: "Zutana Inventada",
        telefono: "+34600000001",
        intereses: ["boxeo", "prueba"],
        nivel: "principiante",
        edad: 30,
        origen: "instagram",
        campana: "enero",
        estado: "nuevo",
        nota: null,
        creadoEn: expect.any(String),
        contactadoEn: null,
      },
    ])
    expect(hayMas).toBe(false)
    expect(recuento).toEqual({ nuevo: 1, contactado: 0, cliente: 0, descartado: 0 })
  })

  it("rechaza lo que no cumple el contrato sin repetir lo recibido", async () => {
    for (const cambio of [
      { telefono: "123" },
      { intereses: [] },
      { edad: 13 },
      { nombre: "<b>Zutana</b>" },
      { estado: "cliente" },
    ]) {
      const respuesta = await enviar(datos(cambio)).expect(400)
      ErrorDeApiSchema.parse(respuesta.body)
      expect(respuesta.text).not.toContain("Zutana")
    }
    expect(await filas()).toEqual([])
  })

  it("responde igual al robot que rellena la trampa, pero no guarda nada", async () => {
    await enviar(datos({ web: "https://ejemplo.test" })).expect(201, {})
    expect(await filas()).toEqual([])
    await enviar(datos({ web: "" })).expect(201, {})
    await unica()
  })

  it("repetir un envío no cambia nada, tampoco con el lead ya atendido o cerrado", async () => {
    const cuerpo = datos()
    await enviar(cuerpo).expect(201, {})
    for (const estado of ["contactado", "cliente"]) {
      await cambiar((await unica()).id, { estado }).expect(200)
      const antes = await unica()
      await enviar(cuerpo).expect(201, {})
      expect(await unica()).toEqual(antes)
    }
  })

  it("une en un solo lead a quien vuelve a escribir y lo sube como nuevo", async () => {
    await enviar(datos({ nivel: "intermedio", origen: "instagram" })).expect(201)
    const { id } = await unica()
    await cambiar(id, { estado: "contactado", nota: "Prefiere tardes" }).expect(200)
    const pasado = new Date("2026-01-01T10:00:00.000Z")
    await entorno.prisma.lead.update({ where: { id }, data: { creadoEn: pasado } })
    const antes = await unica()

    await enviar(
      datos({ nombre: "Zutana I.", telefono: "+34 600-000-001", intereses: ["boxeo"], edad: 41 }),
    ).expect(201, {})
    const despues = await unica()
    expect(despues).toMatchObject({
      id,
      nombre: "Zutana I.",
      intereses: ["prueba", "boxeo"],
      nivel: "intermedio",
      edad: 41,
      origen: "instagram",
      estado: "nuevo",
      nota: "Prefiere tardes",
      contactadoEn: antes.contactadoEn,
    })
    expect(despues.creadoEn.getTime()).toBeGreaterThan(pasado.getTime())
  })

  it("con el lead anterior cerrado crea otro, y no deja reabrir el viejo encima", async () => {
    await enviar(datos()).expect(201)
    const { id } = await unica()
    await cambiar(id, { estado: "descartado" }).expect(200)
    await cambiar(id, { estado: "nuevo" }).expect(200)
    await cambiar(id, { estado: "descartado" }).expect(200)
    await enviar(datos()).expect(201)
    expect(await filas()).toHaveLength(2)

    const conflicto = await cambiar(id, { estado: "contactado" }).expect(409)
    expect(ErrorDeApiSchema.parse(conflicto.body)).toMatchObject({ codigo: "estado_incompatible" })
    const viejo = await entorno.prisma.lead.findUniqueOrThrow({ where: { id } })
    expect(viejo).toMatchObject({ estado: "descartado", contactadoEn: null })
  })

  it("dos envíos simultáneos del mismo teléfono acaban en un lead con todo", async () => {
    // La primera transacción retiene su fila sin confirmar: el envío tiene que esperarla.
    let respuesta: Promise<{ status: number }> | undefined
    await entorno.prisma.$transaction(async (tx) => {
      await tx.lead.create({
        data: {
          operacionId: randomUUID(),
          nombre: "Zutana Inventada",
          telefono: "+34600000001",
          intereses: ["personal"],
        },
      })
      respuesta = enviar(datos({ intereses: ["boxeo"] })).then((r) => r)
      await esperarBloqueo()
    })
    expect((await respuesta!).status).toBe(201)
    expect((await unica()).intereses).toEqual(["personal", "boxeo"])

    const intereses = ["prueba", "personal", "boxeo", "nutricion"]
    const repetido = datos({ telefono: "600000002" })
    const respuestas = await Promise.all([
      ...intereses.map((interes) => enviar(datos({ intereses: [interes] }))),
      ...Array.from({ length: 3 }, () => enviar(repetido)),
    ])
    expect(respuestas.map((r) => r.status)).toEqual(Array(7).fill(201))
    const guardados = await filas()
    expect(guardados).toHaveLength(2)
    expect(guardados.find((fila) => fila.telefono === "+34600000001")?.intereses).toEqual(intereses)
  })

  it("frena a quien insiste desde una dirección, sin afectar a las demás", async () => {
    const ip = otraIp()
    // Un error al rellenar no gasta envíos.
    await enviar(datos({ telefono: "123" }), ip).expect(400)
    for (let i = 0; i < ENVIOS_POR_ORIGEN; i++)
      await enviar(datos({ telefono: `60000001${String(i)}` }), ip).expect(201)
    const respuesta = await enviar(datos({ telefono: "600000019" }), ip).expect(429)
    expect(respuesta.body).toEqual({
      mensaje: expect.any(String),
      reintentarEnSegundos: expect.any(Number),
    })
    expect(respuesta.body.reintentarEnSegundos).toBeGreaterThan(0)
    expect(await filas()).toHaveLength(ENVIOS_POR_ORIGEN)
    await enviar(datos({ telefono: "600000019" })).expect(201)
  })

  it("recorre todas las páginas sin saltos ni repetidos, también con fechas iguales", async () => {
    const total = LEADS_POR_PAGINA * 2 + 7
    await entorno.prisma.lead.createMany({
      data: Array.from({ length: total }, (_, i) => ({
        operacionId: randomUUID(),
        nombre: `Persona ${String(i)}`,
        telefono: `+346001${String(i).padStart(5, "0")}`,
        intereses: ["prueba" as const],
        estado: i % 2 === 0 ? ("nuevo" as const) : ("descartado" as const),
        // Grupos de 40 con la misma fecha: los cortes de página caen dentro de un empate.
        creadoEn: new Date(Date.UTC(2026, 0, 1 + Math.floor(i / 40))),
      })),
    })
    async function recorrer(estado?: EstadoLead): Promise<string[]> {
      const ids: string[] = []
      for (let pagina = 0; pagina < 5; pagina++) {
        const consulta = new URLSearchParams()
        if (estado) consulta.set("estado", estado)
        if (ids.length > 0) consulta.set("despuesDe", ids.at(-1)!)
        const { leads, hayMas, recuento } = await listar(`?${consulta.toString()}`)
        // El recuento es de todos, no de lo filtrado; quien llega entretanto no mueve la página.
        expect(recuento).toEqual({ nuevo: 54 + pagina, contactado: 0, cliente: 0, descartado: 53 })
        ids.push(...leads.map((lead) => lead.id))
        if (!hayMas) return ids
        await enviar(datos({ telefono: `60020000${String(pagina)}` })).expect(201)
      }
      throw new Error("La paginación no termina")
    }
    const esperados = async (estado?: EstadoLead) =>
      (
        await entorno.prisma.lead.findMany({
          where: { estado, nombre: { startsWith: "Persona" } },
          orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
        })
      ).map((fila) => fila.id)

    const todos = await recorrer()
    expect(todos).toHaveLength(total)
    expect(todos).toEqual(await esperados())
    await entorno.prisma.lead.deleteMany({ where: { nombre: "Zutana Inventada" } })
    expect(await recorrer("descartado")).toEqual(await esperados("descartado"))
  })

  it("avisa si la página pedida ya no existe y rechaza consultas mal formadas", async () => {
    for (const consulta of [
      `despuesDe=${randomUUID()}`,
      "despuesDe=1",
      "estado=otro",
      "pagina=2",
    ]) {
      const respuesta = await http().get(`/leads?${consulta}`).set(como()).expect(400)
      ErrorDeApiSchema.parse(respuesta.body)
    }
  })

  it("guarda solo la primera fecha de contacto y permite quitar la nota", async () => {
    await enviar(datos()).expect(201)
    const { id } = await unica()
    const conNota = LeadSchema.parse(
      (await cambiar(id, { nota: "  Llamar el lunes  " }).expect(200)).body,
    )
    expect(conNota).toMatchObject({ estado: "nuevo", nota: "Llamar el lunes", contactadoEn: null })

    const primero = LeadSchema.parse((await cambiar(id, { estado: "contactado" }).expect(200)).body)
    expect(primero.contactadoEn).not.toBeNull()
    expect(primero.nota).toBe("Llamar el lunes")
    await cambiar(id, { estado: "nuevo" }).expect(200)
    const segundo = LeadSchema.parse(
      (await cambiar(id, { estado: "contactado", nota: "" }).expect(200)).body,
    )
    expect(segundo).toMatchObject({ contactadoEn: primero.contactadoEn, nota: null })

    await cambiar(id, {}).expect(400)
    await cambiar("no-es-un-id", { estado: "nuevo" }).expect(400)
    await cambiar(randomUUID(), { estado: "contactado" }).expect(404)
  })

  it("borra de verdad", async () => {
    await enviar(datos()).expect(201)
    const { id } = await unica()
    await http().delete(`/leads/${id}`).set(como()).expect(204, {})
    expect(await filas()).toEqual([])
    await http().delete(`/leads/${id}`).set(como()).expect(404)
  })

  it("un fallo de la base no lleva el nombre ni el teléfono al log", async () => {
    // Nest imprime el error con inspect; un teléfono sin normalizar provoca un rechazo real.
    const error: unknown = await entorno.app
      .get(LeadsService)
      .recibir({ ...datos({ telefono: "600000001" }), intereses: ["prueba"] }, otraIp())
      .catch((fallo: unknown) => fallo)
    const texto = inspect(error, { depth: null, showHidden: true })
    expect(texto).toContain("leads_telefono_check")
    expect(texto).not.toMatch(/Zutana|600000001/)
  })
})
