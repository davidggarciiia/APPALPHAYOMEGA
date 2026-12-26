import { randomUUID } from "node:crypto"
import request from "supertest"
import {
  BandejaFotosSchema,
  ErrorDeApiSchema,
  IntencionSubidaSchema,
  ListadoSolicitudesFotosSchema,
  SolicitudFotosSchema,
} from "@alpha-omega/shared"

import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"
import { jpegSintetico, rutaDeEnlace } from "./imagenes-ayuda.js"

// Imágenes sintéticas; el cliente de prueba aún no tiene ninguna valoración.
describe("Solicitudes de fotos (F04a)", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  const jpeg = jpegSintetico()
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("solicitudes-fotos")
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })
  const http = () => entorno.app.getHttpServer()
  const ruta = (resto = "") =>
    `/seguimiento/clientes/${entorno.ids.cliente!}/solicitudes-fotos${resto}`
  const pedir = (cambios: Record<string, unknown> = {}, rol = "entrenador") =>
    request(http())
      .post(ruta())
      .set(entorno.como(rol))
      .send({
        operacionId: randomUUID(),
        vistas: ["frente", "espalda"],
        fechaLimite: "2026-10-01",
        mensaje: "Con la misma luz que la última vez",
        ...cambios,
      })
  const aportar = (solicitudId: string, vista = "frente", rol = "cliente") =>
    request(http())
      .post("/medios/subidas")
      .set(entorno.como(rol))
      .send({
        operacionId: randomUUID(),
        clienteId: entorno.ids.cliente!,
        destino: { tipo: "solicitud", solicitudId },
        vista,
        etiqueta: null,
        fechaToma: "2026-09-25",
        tipoMime: "image/jpeg",
        bytes: jpeg.length,
      })

  const bandeja = async () =>
    BandejaFotosSchema.parse(
      (
        await request(http())
          .get("/seguimiento/bandeja-fotos")
          .set(entorno.como("entrenador"))
          .expect(200)
      ).body,
    ).clientes

  it("solo el entrenador ve la bandeja y solo contiene clientes activos", async () => {
    await request(http()).get("/seguimiento/bandeja-fotos").expect(401)
    for (const rol of ["cliente", "nutricionista", "empleado"])
      await request(http()).get("/seguimiento/bandeja-fotos").set(entorno.como(rol)).expect(403)
    const clientes = await bandeja()
    const ids = clientes.map((c) => c.clienteId)
    expect(ids).toContain(entorno.ids.cliente)
    expect(ids).toContain(entorno.ids.otro)
    expect(ids).not.toContain(entorno.ids.pendiente)
    expect(ids).not.toContain(entorno.ids.desactivado)
    expect(ids).not.toContain(entorno.ids.entrenador)
    expect(clientes.find((c) => c.clienteId === entorno.ids.cliente)).toMatchObject({
      pendientes: 0,
      recibidas: 0,
      ultimaToma: null,
      fechaLimite: null,
    })
  })

  it("el entrenador pide fotos sin visita previa y un reintento no duplica la solicitud", async () => {
    const operacionId = randomUUID()
    await pedir({ operacionId }, "cliente").expect(403)
    await pedir({ operacionId }, "nutricionista").expect(403)
    const creada = SolicitudFotosSchema.parse((await pedir({ operacionId }).expect(201)).body)
    expect(creada).toMatchObject({ estado: "pendiente", vistas: ["frente", "espalda"], medios: [] })
    expect(SolicitudFotosSchema.parse((await pedir({ operacionId }).expect(201)).body).id).toBe(
      creada.id,
    )
    expect(
      ErrorDeApiSchema.parse((await pedir({ operacionId, vistas: ["frente"] }).expect(409)).body)
        .codigo,
    ).toBe("operacion_incompatible")
    expect(
      ListadoSolicitudesFotosSchema.parse(
        (await request(http()).get(ruta()).set(entorno.como("cliente")).expect(200)).body,
      ).solicitudes.map((s) => s.id),
    ).toEqual([creada.id])
    await request(http()).get(ruta()).set(entorno.como("nutricionista")).expect(403)
    await request(http()).get(ruta()).set(entorno.como("otro")).expect(403)
  })

  it("el cliente aporta solo lo pedido; recibir no es revisar", async () => {
    const solicitud = SolicitudFotosSchema.parse((await pedir().expect(201)).body)
    const revisar = (operacionId = randomUUID()) =>
      request(http())
        .post(ruta(`/${solicitud.id}/revision`))
        .set(entorno.como("entrenador"))
        .send({ operacionId })
    expect(ErrorDeApiSchema.parse((await revisar().expect(409)).body).codigo).toBe(
      "estado_incompatible",
    )
    await aportar(solicitud.id, "perfilIzquierdo").expect(400)
    await aportar(solicitud.id, "frente", "entrenador").expect(403)

    const { medio, subida } = IntencionSubidaSchema.parse(
      (await aportar(solicitud.id).expect(201)).body,
    )
    expect(medio).toMatchObject({
      origen: "cliente",
      solicitudId: solicitud.id,
      valoracionId: null,
    })
    await request(http())
      .put(rutaDeEnlace(subida!.url))
      .set("Content-Type", "image/jpeg")
      .send(jpeg)
      .expect(204)
    await request(http())
      .post(`/medios/${medio.id}/confirmacion`)
      .set(entorno.como("cliente"))
      .expect(200)
    // El cliente ve su propia aportación; el entrenador responsable también.
    await request(http()).get(`/medios/${medio.id}/acceso`).set(entorno.como("cliente")).expect(200)
    await request(http())
      .get(`/medios/${medio.id}/acceso`)
      .set(entorno.como("entrenador"))
      .expect(200)

    const recibida = ListadoSolicitudesFotosSchema.parse(
      (await request(http()).get(ruta()).set(entorno.como("entrenador")).expect(200)).body,
    ).solicitudes.find((s) => s.id === solicitud.id)!
    expect(recibida).toMatchObject({ estado: "recibida", revisadaEn: null })
    expect(recibida.medios.map((m) => m.id)).toEqual([medio.id])

    const operacionId = randomUUID()
    await request(http())
      .post(ruta(`/${solicitud.id}/revision`))
      .set(entorno.como("cliente"))
      .send({ operacionId })
      .expect(403)
    const revisada = SolicitudFotosSchema.parse((await revisar(operacionId).expect(200)).body)
    expect(revisada.estado).toBe("revisada")
    expect(
      SolicitudFotosSchema.parse((await revisar(operacionId).expect(200)).body).revisadaEn,
    ).toBe(revisada.revisadaEn)
    expect(ErrorDeApiSchema.parse((await revisar().expect(409)).body).codigo).toBe(
      "estado_incompatible",
    )
    expect(ErrorDeApiSchema.parse((await aportar(solicitud.id).expect(409)).body).codigo).toBe(
      "estado_incompatible",
    )
  })

  it("la bandeja distingue el plazo pendiente, el envío parcial, la retirada y el cierre", async () => {
    const { ids, prisma } = entorno
    const clienteId = ids.otro!
    const fila = async () => (await bandeja()).find((c) => c.clienteId === clienteId)
    const crear = (fecha: string | null) =>
      prisma.solicitudFotos.create({
        data: {
          clienteId,
          autorId: ids.entrenador!,
          operacionId: randomUUID(),
          vistas: ["frente", "espalda"],
          mensaje: "Privado",
          fechaLimite: fecha ? new Date(fecha) : null,
        },
      })
    await crear(null)
    await crear("2027-01-02")
    const primera = await crear("2026-12-30")
    expect(await fila()).toMatchObject({ pendientes: 6, recibidas: 0, fechaLimite: "2026-12-30" })
    const foto = async (vista: "frente" | "espalda", fechaToma: string) => {
      const { medio, subida } = IntencionSubidaSchema.parse(
        (
          await request(http())
            .post("/medios/subidas")
            .set(entorno.como("otro"))
            .send({
              operacionId: randomUUID(),
              clienteId,
              destino: { tipo: "solicitud", solicitudId: primera.id },
              vista,
              etiqueta: null,
              fechaToma,
              tipoMime: "image/jpeg",
              bytes: jpeg.length,
            })
            .expect(201)
        ).body,
      )
      await request(http())
        .put(rutaDeEnlace(subida!.url))
        .set("Content-Type", "image/jpeg")
        .send(jpeg)
        .expect(204)
      await request(http())
        .post(`/medios/${medio.id}/confirmacion`)
        .set(entorno.como("otro"))
        .expect(200)
      return medio.id
    }
    await foto("frente", "2026-09-25")
    expect(await fila()).toMatchObject({
      pendientes: 5,
      recibidas: 1,
      fechaLimite: "2026-12-30",
      ultimaToma: "2026-09-25",
    })
    const espalda = await foto("espalda", "2026-09-26")
    expect(await fila()).toMatchObject({
      pendientes: 4,
      recibidas: 2,
      fechaLimite: "2027-01-02",
      ultimaToma: "2026-09-26",
    })
    await request(http()).delete(`/medios/${espalda}`).set(entorno.como("otro")).expect(200)
    expect(await fila()).toMatchObject({
      pendientes: 5,
      recibidas: 1,
      fechaLimite: "2026-12-30",
      ultimaToma: "2026-09-25",
    })
    await request(http())
      .post(`/seguimiento/clientes/${clienteId}/solicitudes-fotos/${primera.id}/revision`)
      .set(entorno.como("entrenador"))
      .send({ operacionId: randomUUID() })
      .expect(200)
    expect(await fila()).toMatchObject({
      pendientes: 4,
      recibidas: 0,
      fechaLimite: "2027-01-02",
      ultimaToma: "2026-09-25",
    })
  })

  it("conserva las abiertas aunque haya más de 50 revisadas posteriores", async () => {
    const { prisma, ids } = entorno
    const base = { clienteId: ids.otro!, autorId: ids.entrenador!, vistas: ["frente" as const] }
    const antigua = await prisma.solicitudFotos.create({
      data: { ...base, operacionId: randomUUID(), creadaEn: new Date("2024-01-01") },
    })
    const cerradas = Array.from({ length: 51 }, (_, i) => ({
      ...base,
      id: randomUUID(),
      operacionId: randomUUID(),
      estado: "revisada" as const,
      creadaEn: new Date(Date.UTC(2025, 0, i + 1)),
      recibidaEn: new Date("2025-03-01"),
      revisadaEn: new Date("2025-03-02"),
      revisionOperacionId: randomUUID(),
    }))
    await prisma.solicitudFotos.createMany({ data: cerradas })
    for (const rol of ["entrenador", "otro"]) {
      const { solicitudes } = ListadoSolicitudesFotosSchema.parse(
        (
          await request(http())
            .get(`/seguimiento/clientes/${base.clienteId}/solicitudes-fotos`)
            .set(entorno.como(rol))
            .expect(200)
        ).body,
      )
      expect(solicitudes.map((s) => s.id)).toContain(antigua.id)
      expect(solicitudes.filter((s) => s.estado === "revisada")).toHaveLength(50)
      expect(solicitudes.map((s) => s.id)).not.toContain(cerradas[0]!.id)
    }
  })

  it("no se aporta a solicitudes ajenas o inexistentes", async () => {
    const { prisma, ids } = entorno
    const ajena = await prisma.solicitudFotos.create({
      data: {
        clienteId: ids.otro!,
        autorId: ids.entrenador!,
        operacionId: randomUUID(),
        vistas: ["frente"],
      },
    })
    await aportar(ajena.id).expect(404)
    await aportar(randomUUID()).expect(404)
  })
})
