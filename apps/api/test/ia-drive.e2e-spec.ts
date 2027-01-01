import request from "supertest"
import { HERRAMIENTAS_DE_ENTRENAMIENTO } from "../src/ia/herramientas/entrenamiento.js"
import { entornoIa } from "./ia-ayuda.js"

describe("Migración privada de Drive por MCP", () => {
  let e: Awaited<ReturnType<typeof entornoIa>>
  beforeAll(async () => {
    e = await entornoIa("drive", HERRAMIENTAS_DE_ENTRENAMIENTO)
  })
  afterAll(async () => {
    await e?.cerrar()
  })
  const ficha = {
    nombre: "Eva",
    apellidos: "Prueba",
    documentos: [{ id: "doc_1234567890", tipo: "rutina", titulo: "Rutina 1" }],
    sesiones: [{ nombre: "A", pautas: ["Remo 3x10"] }],
  }
  const correo = "eva@e2e-entrenamiento-ia-drive.test"
  const usar = (datos: Record<string, unknown>) =>
    e.usar<{ estado: string; cliente_id: string | null; id: string }>("migrar_carpeta", datos)
  it("al repetir, conserva una sola ficha sin correo y completa el alta sin mandar una invitación", async () => {
    const a = await usar(ficha)
    expect(a.estado).toBe("falta_correo")
    expect(a.cliente_id).toBeNull()
    expect((await usar(ficha)).id).toBe(a.id)
    const cuenta = await usar({ ...ficha, correo })
    expect(cuenta.id).toBe(a.id)
    expect(cuenta.cliente_id).toBeTruthy()
    expect((await usar({ ...ficha, correo })).cliente_id).toBe(cuenta.cliente_id)
    const u = await e.prisma.usuario.findUniqueOrThrow({
      where: { email: correo },
      include: { tokensActivacion: true },
    })
    expect(u).toMatchObject({
      rol: "cliente",
      estado: "pendiente",
      passwordHash: null,
      tokensActivacion: [],
    })
    const r = await request(e.app.getHttpServer())
      .get("/migraciones-drive")
      .set(e.como("entrenador"))
      .expect(200)
    expect(r.body).toMatchObject([
      { id: a.id, sesiones: ficha.sesiones, documentos: ficha.documentos },
    ])
    const indice = await request(e.app.getHttpServer())
      .get("/migraciones-drive/resumen")
      .set(e.como("entrenador"))
      .expect("Cache-Control", "private, no-store")
      .expect(200)
    expect(indice.body).toEqual([
      {
        id: a.id,
        nombre: ficha.nombre,
        apellidos: ficha.apellidos,
        estado: "pendiente",
        cliente_id: cuenta.cliente_id,
        documentos: 1,
        sesiones: 1,
        plantillas: 0,
        pendientes: 0,
      },
    ])
    await expect(usar({ ...ficha, nombre: "Otra" })).rejects.toThrow()
    await expect(usar({ ...ficha, correo: "otra@example.org" })).rejects.toThrow()
  })
  it("bloquea accesos, campos ajenos, enlaces arbitrarios y documentos repetidos", async () => {
    for (const rol of ["cliente", "nutricionista", "empleado"]) {
      await request(e.app.getHttpServer())
        .get("/migraciones-drive/resumen")
        .set(e.como(rol))
        .expect(403)
      await request(e.app.getHttpServer()).get("/migraciones-drive").set(e.como(rol)).expect(403)
      await request(e.app.getHttpServer())
        .post("/migraciones-drive")
        .set(e.como(rol))
        .send(ficha)
        .expect(403)
    }
    await expect(e.usar("migrar_carpeta", ficha, "nutricionista")).rejects.toThrow()
    for (const datos of [
      { ...ficha, peso_kg: 50 },
      { ...ficha, documentos: [...ficha.documentos, ...ficha.documentos] },
      { ...ficha, documentos: [{ ...ficha.documentos[0], id: "https://example.com/falso" }] },
    ]) {
      await request(e.app.getHttpServer())
        .post("/migraciones-drive")
        .set(e.como("entrenador"))
        .send(datos)
        .expect(400)
    }
  })
  it("no vincula un correo de otro titular ni escribe en la vista previa", async () => {
    const otra = {
      ...ficha,
      nombre: "Marta",
      documentos: [{ ...ficha.documentos[0], id: "doc_0987654321" }],
    }
    await expect(
      usar({ ...otra, correo: "cliente@e2e-entrenamiento-ia-drive.test" }),
    ).rejects.toThrow()
    expect((await usar({ ...otra, solo_comprobar: true })).estado).toBe("falta_correo")
    expect(
      (
        await request(e.app.getHttpServer()).get("/migraciones-drive").set(e.como("entrenador"))
      ).body.some((f: { nombre: string }) => f.nombre === "Marta"),
    ).toBe(false)
  })
  it("completa una ficha por ID confirmado sin generar correo y conserva todas las fuentes", async () => {
    const datos = {
      ...ficha,
      nombre: "pendiente",
      apellidos: undefined,
      documentos: [{ ...ficha.documentos[0], id: "origen_pendiente_01" }],
    }
    const a = await usar(datos)
    const antes = await e.usar<{ vinculos: { revision: number } }>("ver_migraciones", {
      id: a.id,
      detalle: true,
    })
    const orden = { id: a.id, cliente_id: e.ids.pendiente, revision: antes.vinculos.revision }
    const sim = await e.usar("vincular_drive", { ...orden, solo_comprobar: true })
    expect(sim).toMatchObject({ simulacion: true, cambios: true, cuenta_creada: false })
    expect(await e.usar("ver_migraciones", { id: a.id })).toMatchObject({ cliente_id: null })
    await expect(
      e.usar("vincular_drive", { ...orden, cliente_id: e.ids.cliente }),
    ).rejects.toThrow()
    await expect(
      e.usar("vincular_drive", { ...orden, correo: "otro@example.org" }),
    ).rejects.toThrow()
    expect(await e.usar("vincular_drive", orden)).toMatchObject({
      revision: 1,
      cliente_id: e.ids.pendiente,
    })
    await expect(e.usar("vincular_drive", orden)).rejects.toThrow()
    expect(await e.usar("vincular_drive", { ...orden, revision: 1 })).toMatchObject({
      cambios: false,
      revision: 1,
    })
    const otro = { ...datos.documentos[0], id: "origen_nuevo_pendiente" }
    await expect(usar({ nombre: "pendiente", documentos: [otro] })).rejects.toThrow()
    const conMas = { nombre: "pendiente", expediente_id: a.id, revision: 1, documentos: [otro] }
    expect(await usar(conMas)).toMatchObject({ documentos: 2, revision: 2 })
    expect(await usar(datos)).toMatchObject({ documentos: 2, cambios: false, revision: 2 })
    const viaCliente = await request(e.app.getHttpServer())
      .get("/migraciones-drive/cliente/" + e.ids.pendiente)
      .set(e.como("entrenador"))
      .expect(200)
    expect(viaCliente.body.detalle.expediente).toMatchObject({
      id: a.id,
      documentos: [...datos.documentos, otro],
      sesiones: datos.sesiones,
    })
    expect(await e.prisma.tokenActivacion.count({ where: { usuarioId: e.ids.pendiente } })).toBe(0)
  })

  it("une la plantilla por referencia sin publicarla, detecta revisiones y permite quitar solo el vínculo", async () => {
    const datos = {
      nombre: "otro",
      documentos: [{ ...ficha.documentos[0], id: "referencia_rutinas" }],
      cliente_id: e.ids.otro,
    }
    const a = await usar(datos)
    const p = await e.prisma.rutinaGuardada.create({
      data: { nombre: "Fuerza", creadorId: e.ids.entrenador!, patron: e.plan().patron },
    })
    const id = a.id
    const ref = { rutina_id: p.id, revision: 0 }
    const orden = { id, revision: 0, plantillas: [ref] }
    const obsoleta = await request(e.app.getHttpServer())
      .patch("/migraciones-drive/" + id + "/vinculos")
      .set(e.como("entrenador"))
      .send({ revision: 0, plantillas: [{ ...ref, revision: 7 }] })
      .expect(409)
    expect(obsoleta.body).toMatchObject({ statusCode: 409, codigo: "revision_obsoleta" })
    await expect(
      e.usar("vincular_drive", { ...orden, plantillas: [{ ...ref, revision: 3 }] }),
    ).rejects.toThrow()
    await expect(e.usar("vincular_drive", { ...orden, plantillas: [ref, ref] })).rejects.toThrow()
    await expect(e.usar("vincular_drive", { ...orden, quitar: [p.id] })).rejects.toThrow()
    const alta = await e.usar("vincular_drive", orden)
    expect(alta).toMatchObject({ plantillas: 1, revision: 1, cuenta_creada: false })
    expect(await e.usar("ver_migraciones", { id, detalle: true })).toMatchObject({
      vinculos: { plantillas: [{ ...ref, nombre: "Fuerza", revision_actual: 0 }] },
    })
    await e.prisma.rutinaGuardada.update({ where: { id: p.id }, data: { revision: 1 } })
    expect(await e.usar("ver_migraciones", { id, detalle: true })).toMatchObject({
      vinculos: { plantillas: [{ ...ref, revision_actual: 1 }] },
    })
    await expect(e.usar("vincular_drive", { ...orden, revision: 1 })).rejects.toThrow()
    expect(
      await usar({ ...datos, revision: 1, plantillas: [{ ...ref, revision: 1 }] }),
    ).toMatchObject({ plantillas: 1, revision: 2 })
    expect(await e.usar("vincular_drive", { id, revision: 2, quitar: [p.id] })).toMatchObject({
      plantillas: 0,
      revision: 3,
    })
    expect(await e.prisma.rutinaGuardada.count({ where: { id: p.id } })).toBe(1)
    expect(await e.prisma.planEntrenamiento.count({ where: { clienteId: e.ids.otro } })).toBe(0)
    for (const rol of ["cliente", "empleado", "nutricionista"]) {
      await request(e.app.getHttpServer())
        .get("/migraciones-drive/" + id + "/detalle")
        .set(e.como(rol))
        .expect(403)
      await request(e.app.getHttpServer())
        .get("/migraciones-drive/cliente/" + e.ids.otro)
        .set(e.como(rol))
        .expect(403)
      await request(e.app.getHttpServer())
        .patch("/migraciones-drive/" + id + "/vinculos")
        .set(e.como(rol))
        .send({ revision: 3, cliente_id: e.ids.otro })
        .expect(403)
    }
  })
  it("no vincula por parecido, no vincula cuentas desactivadas y revierte un alta si la plantilla es de otro autor", async () => {
    const datos = {
      nombre: "Verónica",
      documentos: [{ ...ficha.documentos[0], id: "expediente_rechazado" }],
    }
    const ajena = await e.prisma.rutinaGuardada.create({
      data: { nombre: "Ajena", creadorId: e.ids.otro!, patron: e.plan().patron },
    })
    const email = "otra@e2e-entrenamiento-ia-drive.test"
    await expect(
      usar({ ...datos, correo: email, plantillas: [{ rutina_id: ajena.id, revision: 0 }] }),
    ).rejects.toThrow()
    expect(await e.prisma.usuario.count({ where: { email } })).toBe(0)
    await expect(usar({ ...datos, cliente_id: e.ids.otro })).rejects.toThrow()
    await expect(
      usar({ ...datos, nombre: "desactivado", cliente_id: e.ids.desactivado }),
    ).rejects.toThrow()
    await expect(
      usar({ ...datos, nombre: "entrenador", cliente_id: e.ids.entrenador }),
    ).rejects.toThrow()
    const a = await usar({ ...datos, nombre: "Marina Peña" })
    await expect(
      usar({ ...datos, nombre: "Marina Pena", expediente_id: a.id, revision: 0 }),
    ).rejects.toThrow()
  })
  it("una carrera entre actualizaciones conserva una sola versión", async () => {
    const datos = {
      nombre: "Carmen",
      documentos: [{ ...ficha.documentos[0], id: "expediente_simultaneo" }],
    }
    const a = await usar(datos)
    const resultados = await Promise.allSettled(
      ["A", "B"].map((opcion) =>
        usar({ ...datos, expediente_id: a.id, revision: 0, revisar: [opcion] }),
      ),
    )
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1)
    expect(await e.usar("ver_migraciones", { id: a.id, detalle: true })).toMatchObject({
      vinculos: { revision: 1 },
    })
  })
})
