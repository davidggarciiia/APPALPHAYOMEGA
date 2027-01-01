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
    await expect(usar({ ...ficha, nombre: "Otra" })).rejects.toThrow()
    await expect(usar({ ...ficha, correo: "otra@example.org" })).rejects.toThrow()
  })
  it("bloquea accesos, campos ajenos, enlaces arbitrarios y documentos repetidos", async () => {
    for (const rol of ["cliente", "nutricionista", "empleado"]) {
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
})
