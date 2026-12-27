import { randomUUID } from "node:crypto"
import request from "supertest"
import { PlanAsignadoSchema } from "@alpha-omega/shared"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Lectura conjunta de avisos del entrenador", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("lecturas-conjuntas")
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })
  const base = "/notificaciones/entrenador"
  const http = () => request(entorno.app.getHttpServer())
  const marcar = (clientes: unknown[], rol = "entrenador") =>
    http()
      .post(base + "/lecturas")
      .set(entorno.como(rol))
      .send({ clientes })

  it("solo admite la acción expresa del entrenador y una lista acotada", async () => {
    const cliente = {
      id: entorno.ids.cliente,
      fotos: null,
      entrenamiento: { total: 1, ultimaId: randomUUID() },
    }
    await http()
      .post(base + "/lecturas")
      .send({ clientes: [cliente] })
      .expect(401)
    for (const rol of ["cliente", "empleado", "nutricionista"])
      await marcar([cliente], rol).expect(403)
    await marcar([]).expect(400)
    await marcar([cliente, cliente]).expect(400)
    await marcar([{ ...cliente, usuarioId: entorno.ids.entrenador }]).expect(400)
    await marcar([{ ...cliente, entrenamiento: null }]).expect(400)
    await http()
      .post(base + "/lecturas")
      .set(entorno.como("entrenador"))
      .query({ usuarioId: entorno.ids.otro })
      .send({ clientes: [cliente] })
      .expect(400)
  })

  it("mantiene los avisos nuevos sin leer, valida cada cabecera y nunca revisa fotos ni sesiones", async () => {
    const { prisma, ids } = entorno
    const entrenador = ids.entrenador!,
      clienteId = ids.cliente!,
      pendiente = ids.pendiente!
    const plan = await http()
      .post(`/entrenamiento/clientes/${clienteId}/planes`)
      .set(entorno.como("entrenador"))
      .send(entorno.plan())
      .expect(201)
    const sesionId = PlanAsignadoSchema.parse(plan.body).sesiones[0]!.agenda.id
    const avisos = Array.from({ length: 6 }, (_, i) => ({
      id: randomUUID(),
      clienteId,
      sesionId,
      autorId: clienteId,
      audiencia: i === 4 ? "cliente" : "entrenador",
      tipo: i === 5 ? "sesion_revisada" : "comentario",
      creadaEn: new Date(2026, 1, i + 1),
    }))
    await prisma.novedadEntrenamiento.createMany({ data: avisos })
    await prisma.lecturaNovedad.create({ data: { usuarioId: clienteId, novedadId: avisos[2]!.id } })
    const fotos = Array.from({ length: 53 }, (_, i) => ({
      id: randomUUID(),
      clienteId: i === 51 ? pendiente : i === 52 ? ids.desactivado! : clienteId,
      autorId: entrenador,
      operacionId: randomUUID(),
      vistas: ["frente" as const],
      estado: i === 1 ? ("revisada" as const) : ("recibida" as const),
      recibidaEn: new Date(2026, 0, i + 1),
      revisadaEn: i === 1 ? new Date(2026, 0, 3) : null,
    }))
    await prisma.solicitudFotos.createMany({ data: fotos })
    await prisma.lecturaAvisoSeguimiento.create({
      data: {
        usuarioId: entrenador,
        avisoId: fotos[2]!.id,
        tipo: "fotosRecibidas",
        leidoEn: new Date("2026-04-04T00:00:00Z"),
      },
    })
    const cabecera = {
      id: clienteId,
      entrenamiento: { total: 4, ultimaId: avisos[3]!.id },
      fotos: { total: 50, ultimaId: fotos[50]!.id },
    }
    const otra = {
      id: pendiente,
      entrenamiento: null,
      fotos: { total: 1, ultimaId: fotos[51]!.id },
    }
    const contar = async () =>
      (
        await http()
          .get(base + "/sin-leer")
          .set(entorno.como("entrenador"))
          .expect(200)
      ).body.sinLeer as number
    const inicial = await contar()
    expect(inicial).toBe(4 + 48 + 1)
    for (const grupo of [
      [
        cabecera,
        { ...otra, id: ids.desactivado, fotos: { ...otra.fotos, ultimaId: fotos[52]!.id } },
      ],
      [cabecera, { ...otra, fotos: { ...otra.fotos, ultimaId: fotos[50]!.id } }],
      [otra, { ...cabecera, entrenamiento: { ...cabecera.entrenamiento, total: 2 } }],
      [
        otra,
        { ...cabecera, entrenamiento: { ...cabecera.entrenamiento, ultimaId: avisos[4]!.id } },
      ],
      [otra, { ...cabecera, fotos: { ...cabecera.fotos, ultimaId: fotos[49]!.id } }],
      [otra, { ...cabecera, id: ids.otro }],
    ]) {
      await marcar(grupo).expect(409)
      expect(await contar()).toBe(inicial)
    }
    const nuevo = { ...avisos[0]!, id: randomUUID(), creadaEn: new Date(2026, 1, 7) }
    await prisma.novedadEntrenamiento.create({ data: nuevo })
    await marcar([cabecera, otra]).expect(409)
    expect(await contar()).toBe(inicial + 1)
    // Se puede actuar sobre un solo canal sin tocar los demás.
    await marcar([{ ...cabecera, entrenamiento: null }, otra]).expect(200, { leidas: 49 })
    expect(await contar()).toBe(5)
    expect(await prisma.lecturaNovedad.count({ where: { usuarioId: entrenador } })).toBe(0)
    const actual = { ...cabecera, entrenamiento: { total: 5, ultimaId: nuevo.id } }
    const resultados = await Promise.all([marcar([actual, otra]), marcar([actual, otra])])
    expect(resultados.map((r) => r.status)).toEqual([200, 200])
    expect(resultados.map((r) => r.body.leidas).sort()).toEqual([0, 5])
    await marcar([actual, otra]).expect(200, { leidas: 0 })
    expect(await contar()).toBe(0)
    const lecturas = await prisma.lecturaNovedad.findMany({ where: { usuarioId: entrenador } })
    expect(lecturas.map((l) => l.novedadId).sort()).toEqual(
      [nuevo.id, ...avisos.slice(0, 4).map((n) => n.id)].sort(),
    )
    const fotografias = await prisma.lecturaAvisoSeguimiento.findMany({
      where: { usuarioId: entrenador },
    })
    expect(fotografias.map((f) => f.avisoId).sort()).toEqual(
      fotos
        .slice(2, 52)
        .map((f) => f.id)
        .sort(),
    )
    expect(fotografias.find((f) => f.avisoId === fotos[2]!.id)?.leidoEn.toISOString()).toBe(
      "2026-04-04T00:00:00.000Z",
    )
    expect(await prisma.solicitudFotos.count({ where: { estado: "revisada" } })).toBe(1)
    expect(
      (await prisma.sesionEntrenamiento.findUniqueOrThrow({ where: { id: sesionId } })).revisadaEn,
    ).toBeNull()
  })
})
