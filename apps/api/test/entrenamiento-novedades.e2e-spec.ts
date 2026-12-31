import { randomUUID } from "node:crypto"
import request from "supertest"
import { PlanAsignadoSchema } from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Compatibilidad de revisión y novedades por usuario", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("novedades")
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })

  async function preparar() {
    const datos = entorno.plan()
    const respuesta = await request(entorno.app.getHttpServer())
      .post(`/entrenamiento/clientes/${entorno.ids.cliente}/planes`)
      .set(entorno.como("entrenador"))
      .send(datos)
      .expect(201)
    const id = PlanAsignadoSchema.parse(respuesta.body).sesiones[0]!.agenda.id
    return { id, datos, base: `/entrenamiento/sesiones/${id}` }
  }

  it("conserva la revisión histórica sin mostrar avisos ni contarlos para el cliente", async () => {
    const { id, datos, base } = await preparar()
    const { app, como, ids } = entorno
    await request(app.getHttpServer()).put(`${base}/revision`).set(como("entrenador")).expect(409)
    await request(app.getHttpServer())
      .patch(`/agenda/sesiones/${id}/fecha`)
      .set(como("cliente"))
      .send({ fecha: "2026-09-15", revision: 0 })
      .expect(200)
    const trasMover = await request(app.getHttpServer())
      .get(base)
      .set(como("entrenador"))
      .expect(200)
    expect(trasMover.body.revisadaEn).toBeNull()
    const trainerFeed = `/entrenamiento/clientes/${ids.cliente}/novedades`
    const cambio = await request(app.getHttpServer())
      .get(trainerFeed)
      .set(como("entrenador"))
      .expect(200)
    expect(cambio.body.novedades).toEqual([
      expect.objectContaining({ sesionId: id, tipo: "fecha_cambiada", leidaEn: null }),
    ])

    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion: 0,
        revisionBorrador: 0,
        registro: {
          notas: null,
          series: [
            {
              serieId: datos.patron.sesiones[0]!.ejercicios[0]!.series[0]!.id,
              tipoMedicion: "repeticiones",
              pesoKg: 20,
              repeticiones: 10,
              hecha: true,
            },
          ],
        },
      })
      .expect(200)
    await request(app.getHttpServer()).get(base).set(como("entrenador")).expect(200)
    expect(
      (await request(app.getHttpServer()).get(base).set(como("entrenador")).expect(200)).body
        .revisadaEn,
    ).toBeNull()
    const revisada = await request(app.getHttpServer())
      .put(`${base}/revision`)
      .set(como("entrenador"))
      .expect(200)
    expect(revisada.body.revisadaEn).toEqual(expect.any(String))
    const repetida = await request(app.getHttpServer())
      .put(`${base}/revision`)
      .set(como("entrenador"))
      .expect(200)
    expect(repetida.body.revisadaEn).toBe(revisada.body.revisadaEn)
    await request(app.getHttpServer()).put(`${base}/revision`).set(como("cliente")).expect(403)
    await request(app.getHttpServer())
      .put(`${base}/revision`)
      .set(como("nutricionista"))
      .expect(403)
    await request(app.getHttpServer())
      .get(`/entrenamiento/clientes/${ids.cliente}/novedades`)
      .set(como("otro"))
      .expect(404)
    await request(app.getHttpServer()).get(trainerFeed).set(como("nutricionista")).expect(403)
    const cliente = await request(app.getHttpServer())
      .get(trainerFeed)
      .set(como("cliente"))
      .expect(200)
    // Solo el plan nuevo: la revisión no se anuncia.
    expect(cliente.body).toEqual({
      novedades: [expect.objectContaining({ tipo: "plan_publicado" })],
      total: 1,
      sinLeer: 1,
    })
    expect(
      await entorno.prisma.novedadEntrenamiento.count({
        where: { sesionId: id, tipo: "sesion_revisada" },
      }),
    ).toBe(1)
  })

  it("marca eventos concretos solo para quien los leyó", async () => {
    const { id, datos, base } = await preparar()
    const { app, como, ids, prisma } = entorno
    const original = await prisma.usuario.findUniqueOrThrow({ where: { id: ids.entrenador } })
    const segundo = await prisma.usuario.create({
      data: {
        nombre: "segundo entrenador",
        email: "segundo@e2e-entrenamiento-novedades.test",
        passwordHash: original.passwordHash,
        rol: "entrenador",
        estado: "activo",
      },
    })
    const login = await request(app.getHttpServer())
      .post("/auth/login")
      .send({
        email: "segundo@e2e-entrenamiento-novedades.test",
        contrasena: "Prueba-entrenamiento-2026!",
      })
      .expect(200)
    const comoSegundo = { Authorization: `Bearer ${login.body.tokenAcceso}` }
    await request(app.getHttpServer())
      .post(`${base}/enviar`)
      .set(como("cliente"))
      .send({
        operacionId: randomUUID(),
        revisionPrescripcion: 0,
        revisionBorrador: 0,
        registro: {
          notas: null,
          series: [
            {
              serieId: datos.patron.sesiones[0]!.ejercicios[0]!.series[0]!.id,
              tipoMedicion: "repeticiones",
              pesoKg: 20,
              repeticiones: 10,
              hecha: true,
            },
          ],
        },
      })
      .expect(200)
    const feed = `/entrenamiento/clientes/${ids.cliente}/novedades`
    const antes = await request(app.getHttpServer()).get(feed).set(como("entrenador")).expect(200)
    const novedadId = antes.body.novedades[0].id as string
    expect(antes.body.novedades[0]).toMatchObject({
      tipo: "entrenamiento_enviado",
      sesionId: id,
      leidaEn: null,
    })
    await request(app.getHttpServer())
      .post(`${base}/novedades/leidas`)
      .set(como("entrenador"))
      .send({ novedadIds: [novedadId] })
      .expect(200)
    expect(
      (await request(app.getHttpServer()).get(feed).set(como("entrenador")).expect(200)).body
        .novedades[0].leidaEn,
    ).toEqual(expect.any(String))
    expect(
      (await request(app.getHttpServer()).get(feed).set(comoSegundo).expect(200)).body.novedades[0]
        .leidaEn,
    ).toBeNull()
    await request(app.getHttpServer())
      .post(`${base}/novedades/leidas`)
      .set(como("cliente"))
      .send({ novedadIds: [novedadId] })
      .expect(404)
    await request(app.getHttpServer())
      .post(`${base}/novedades/leidas`)
      .set(como("otro"))
      .send({ novedadIds: [novedadId] })
      .expect(404)
    await prisma.usuario.delete({ where: { id: segundo.id } })
  })

  it("conserva los totales al paginar, ordena empates y no cruza lectores ni destinatarios", async () => {
    const { app, como, ids, prisma } = entorno
    const http = () => request(app.getHttpServer())
    const clienteId = ids.otro!
    const respuesta = await http()
      .post(`/entrenamiento/clientes/${clienteId}/planes`)
      .set(como("entrenador"))
      .send(entorno.plan())
      .expect(201)
    const sesionId = PlanAsignadoSchema.parse(respuesta.body).sesiones[0]!.agenda.id
    // El aviso del propio plan no entra en este recuento.
    await prisma.novedadEntrenamiento.deleteMany({ where: { sesionId } })
    const clave = Array.from({ length: 5 }, () => randomUUID()).sort()
    await prisma.usuario.update({
      where: { id: ids.entrenador! },
      data: { nombre: "N".repeat(80), apellidos: "A".repeat(110) },
    })
    await prisma.novedadEntrenamiento.createMany({
      data: clave.map((id, i) => ({
        id,
        clienteId,
        sesionId,
        autorId: i === 3 ? clienteId : ids.entrenador!,
        creadaEn: new Date("2026-10-25T13:00:00Z"),
        audiencia: i === 3 ? "entrenador" : "cliente",
        tipo: i === 4 ? "sesion_revisada" : "comentario",
      })),
    })
    await prisma.lecturaNovedad.createMany({
      data: [
        { novedadId: clave[2]!, usuarioId: clienteId },
        { novedadId: clave[0]!, usuarioId: ids.cliente! },
      ],
    })
    const feed = `/entrenamiento/clientes/${clienteId}/novedades`
    const leer = (desplazamiento: number) =>
      http().get(feed).query({ limite: 1, desplazamiento }).set(como("otro")).expect(200)
    const primero = await leer(0)
    expect(primero.body).toEqual({
      total: 3,
      sinLeer: 2,
      novedades: [
        {
          id: clave[0],
          clienteId,
          sesionId,
          sesionNombre: "Fuerza",
          tipo: "comentario",
          creadaEn: "2026-10-25T13:00:00.000Z",
          leidaEn: null,
          autor: {
            id: ids.entrenador,
            nombre: `${"N".repeat(59)}…${"A".repeat(60)}`,
            rol: "entrenador",
          },
        },
      ],
    })
    expect((await leer(1)).body.novedades[0].id).toBe(clave[1])
    expect((await leer(2)).body.novedades[0]).toMatchObject({
      id: clave[2],
      leidaEn: expect.any(String),
    })
    expect((await leer(3)).body).toEqual({ total: 3, sinLeer: 2, novedades: [] })
    await http().get(feed).set(como("cliente")).expect(404)
    await http()
      .get(`/entrenamiento/clientes/${ids.entrenador}/novedades`)
      .set(como("entrenador"))
      .expect(404)
    const marcar = (novedadIds: string[], lector = "otro") =>
      http()
        .post(`/entrenamiento/sesiones/${sesionId}/novedades/leidas`)
        .set(como(lector))
        .send({ novedadIds })
    await marcar([clave[0]!, clave[3]!]).expect(404)
    await marcar([clave[0]!], "cliente").expect(404)
    expect((await leer(0)).body.sinLeer).toBe(2)
    for (let i = 0; i < 2; i++) await marcar(clave.slice(0, 2)).expect(200, { leidas: 2 })
    expect((await leer(3)).body).toEqual({ total: 3, sinLeer: 0, novedades: [] })
    expect(primero.headers["cache-control"]).toContain("no-store")
  })
})
