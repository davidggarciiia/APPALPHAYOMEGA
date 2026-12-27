import { randomUUID } from "node:crypto"
import request from "supertest"
import {
  PaginaNotificacionesEntrenadorSchema,
  PaginaResumenAvisosSchema,
  PREFERENCIA_RESUMEN_AVISOS,
  PlanAsignadoSchema,
  type PaginaNotificacionesEntrenador,
} from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Notificaciones agrupadas del entrenador", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  const base = "/notificaciones/entrenador"
  const http = () => entorno.app.getHttpServer()
  const consultar = (ruta: string) => request(http()).get(ruta).set(entorno.como("entrenador"))
  const pagina = async (despues?: string) =>
    PaginaNotificacionesEntrenadorSchema.parse(
      (await consultar(despues ? `${base}?despues=${despues}` : base).expect(200)).body,
    )

  beforeAll(async () => {
    entorno = await entornoEntrenamiento("bandeja")
  })

  afterAll(async () => {
    await entorno?.cerrar()
  })

  it.each([base, `${base}/sin-leer`])(
    "protege %s y no permite suplantar al lector",
    async (ruta) => {
      await request(http()).get(ruta).expect(401)
      for (const rol of ["cliente", "nutricionista", "empleado"]) {
        await request(http()).get(ruta).set(entorno.como(rol)).expect(403)
      }
      await consultar(ruta).query({ usuarioId: entorno.ids.cliente }).expect(400)
    },
  )

  it("limita cada bandeja, mantiene los no leídos antiguos y excluye bajas y otros destinatarios", async () => {
    const { prisma, ids } = entorno
    const clienteId = ids.cliente!
    const entrenador = ids.entrenador!
    const respuesta = await request(http())
      .post(`/entrenamiento/clientes/${clienteId}/planes`)
      .set(entorno.como("entrenador"))
      .send(entorno.plan())
      .expect(201)
    const sesionId = PlanAsignadoSchema.parse(respuesta.body).sesiones[0]!.agenda.id
    const novedades = Array.from({ length: 12 }, (_, i) => ({
      id: randomUUID(),
      sesionId,
      clienteId,
      autorId: clienteId,
      audiencia: i === 10 ? "cliente" : "entrenador",
      tipo: i === 11 ? "sesion_revisada" : "comentario",
      creadaEn: new Date(2026, 0, i + 1),
    }))
    await prisma.novedadEntrenamiento.createMany({ data: novedades })
    await prisma.lecturaNovedad.createMany({
      data: [
        { usuarioId: entrenador, novedadId: novedades[9]!.id },
        { usuarioId: clienteId, novedadId: novedades[8]!.id },
      ],
    })
    // 26 carteras con actividad, incluidas pendientes, y otra de baja.
    const extra = Array.from({ length: 24 }, () => randomUUID())
    await prisma.usuario.createMany({
      data: extra.map(
        (id) =>
          ({
            id,
            nombre: "Prueba",
            rol: "cliente",
            estado: "activo",
            email: `${id}@e2e-entrenamiento-bandeja.test`,
          }) as const,
      ),
    })
    const fotos = [
      ids.desactivado!,
      ids.pendiente!,
      ...extra,
      ...Array<string>(51).fill(clienteId),
    ].map((id, i) => ({
      id: randomUUID(),
      clienteId: id,
      autorId: entrenador,
      operacionId: randomUUID(),
      vistas: ["frente" as const],
      estado: i === 27 ? ("revisada" as const) : ("recibida" as const),
      recibidaEn: new Date(2026, 0, i + 1),
      revisadaEn: i === 27 ? new Date(2026, 0, i + 2) : null,
    }))
    await prisma.solicitudFotos.createMany({ data: fotos })
    await prisma.lecturaAvisoSeguimiento.createMany({
      data: [
        { usuarioId: entrenador, avisoId: fotos[28]!.id, tipo: "fotosRecibidas" },
        { usuarioId: clienteId, avisoId: fotos[29]!.id, tipo: "fotosRecibidas" },
      ],
    })
    const clientes: PaginaNotificacionesEntrenador["clientes"] = []
    let actual = await pagina()
    expect(actual.clientes).toHaveLength(25)
    expect(actual.siguiente).toBeTruthy()
    for (;;) {
      clientes.push(...actual.clientes)
      if (!actual.siguiente) break
      actual = await pagina(actual.siguiente)
    }
    const idsClientes = clientes.map((c) => c.id)
    expect(new Set(idsClientes).size).toEqual(idsClientes.length)
    expect(idsClientes).toEqual(expect.arrayContaining([clienteId, ids.pendiente, ...extra]))
    expect(idsClientes).not.toContain(ids.desactivado)
    expect(idsClientes).not.toContain(ids.otro)
    const buzon = clientes.find((c) => c.id === clienteId)!
    const entrenamiento = await consultar(
      `/entrenamiento/clientes/${clienteId}/novedades?limite=8`,
    ).expect(200)
    const seguimiento = await consultar(`/seguimiento/clientes/${clienteId}/avisos`).expect(200)
    expect(buzon.entrenamiento).toEqual(entrenamiento.body)
    expect(buzon.entrenamiento).toMatchObject({ total: 10, sinLeer: 9 })
    expect(buzon.seguimiento).toEqual(seguimiento.body)
    expect(buzon.seguimiento.sinLeer).toBe(48)
    const contador = await consultar(`${base}/sin-leer`).expect(200)
    expect(contador.headers["cache-control"]).toContain("no-store")
    expect((await consultar(base).expect(200)).headers["cache-control"]).toContain("no-store")
    const compacto = PaginaResumenAvisosSchema.parse(
      (await consultar(base).set("Prefer", PREFERENCIA_RESUMEN_AVISOS).expect(200)).body,
    )
    expect(compacto.siguiente).toBeNull()
    expect(compacto.clientes).toEqual(
      clientes.map((c) => ({
        ...c,
        entrenamiento: { ...c.entrenamiento, novedades: c.entrenamiento.novedades.slice(0, 1) },
        seguimiento: {
          ...c.seguimiento,
          total: c.seguimiento.avisos.length,
          avisos: c.seguimiento.avisos.slice(0, 1),
        },
      })),
    )
    const mitad = compacto.clientes[10]!
    const restantes = await consultar(base)
      .set("Prefer", PREFERENCIA_RESUMEN_AVISOS)
      .query({ despues: mitad.id })
      .expect(200)
    expect(restantes.body).toEqual({ ...compacto, clientes: compacto.clientes.slice(11) })
    const fin = await consultar(base)
      .set("Prefer", PREFERENCIA_RESUMEN_AVISOS)
      .query({ despues: compacto.clientes.at(-1)!.id })
      .expect(200)
    expect(fin.body).toEqual({ resumen: true, clientes: [], siguiente: null })
    expect((await consultar(base).set("Prefer", "otro-formato").expect(200)).body).toEqual(
      await pagina(),
    )
    expect(contador.body).toEqual({
      sinLeer: clientes.reduce((n, c) => n + c.entrenamiento.sinLeer + c.seguimiento.sinLeer, 0),
    })
  })
})
