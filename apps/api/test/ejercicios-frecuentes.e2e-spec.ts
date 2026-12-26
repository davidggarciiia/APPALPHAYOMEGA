import { randomUUID } from "node:crypto"
import { IndiceEjerciciosSchema } from "@alpha-omega/shared"
import request from "supertest"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

const RUTA = "/ejercicios/indice/frecuentes"
const PREFIJO = "e2e-entrenamiento-frecuentes"

describe("Ejercicios frecuentes del entrenador", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("frecuentes")
  })
  afterAll(async () => {
    await entorno?.cerrar()
  })

  function leer(rol = "entrenador") {
    return request(entorno.app.getHttpServer()).get(RUTA).set(entorno.como(rol))
  }
  async function crear(nombre: string, retirado = false) {
    const titulo = PREFIJO + "-" + nombre
    const fila = await entorno.prisma.ejercicio.create({
      data: {
        nombre: titulo,
        nombreNormalizado: titulo,
        grupoPrincipal: "espalda",
        instrucciones: "Texto que no debe llegar a la lista",
        ...(retirado && { estado: "retirado", retiradoEn: new Date() }),
        gruposSecundarios: { create: [{ grupo: "biceps" }] },
      },
    })
    return fila.id
  }
  function patron(ids: string[]) {
    const { patron } = entorno.plan()
    patron.sesiones[0]!.ejercicios = ids.map((ejercicioId) => ({
      ...entorno.plan().patron.sesiones[0]!.ejercicios[0]!,
      ejercicioId,
    }))
    return patron
  }

  it("una cuenta sin planes o rutinas ve una lista vacía. Solo el entrenador tiene acceso", async () => {
    await request(entorno.app.getHttpServer()).get(RUTA).expect(401)
    for (const rol of ["cliente", "nutricionista", "empleado"]) await leer(rol).expect(403)
    const respuesta = await leer().expect(200)
    expect(respuesta.headers["cache-control"]).toContain("no-store")
    expect(respuesta.body).toEqual({ ejercicios: [], total: 0 })
  })

  it("cada plan y rutina cuenta una vez, omite retirados y aísla los datos de otros entrenadores", async () => {
    const frecuente = await crear("press")
    const repetido = await crear("apertura")
    const retirado = await crear("retirado", true)
    const ajeno = await crear("ajeno")
    const base = entorno.plan()
    await request(entorno.app.getHttpServer())
      .post(`/entrenamiento/clientes/${entorno.ids.cliente}/planes`)
      .set(entorno.como("entrenador"))
      .send({ ...base, semanas: 3, patron: patron([repetido, repetido, repetido, frecuente]) })
      .expect(201)
    const otro = await entorno.prisma.usuario.create({
      data: {
        nombre: "Otro entrenador",
        email: "otro-profesional@" + PREFIJO + ".test",
        passwordHash: "sin-acceso",
        rol: "entrenador",
        estado: "activo",
      },
    })
    await entorno.prisma.rutinaGuardada.createMany({
      data: [
        {
          nombre: "Plantilla particular",
          creadorId: entorno.ids.entrenador!,
          patron: patron([frecuente, retirado]),
        },
        { nombre: "Otra plantilla", creadorId: otro.id, patron: patron([ajeno]) },
      ],
    })
    const respuesta = await leer().query({ creadorId: otro.id }).expect(200)
    const indice = IndiceEjerciciosSchema.parse(respuesta.body)
    expect(indice.total).toBe(2)
    expect(indice.ejercicios.map((e) => e.id)).toEqual([frecuente, repetido])
    expect(indice.ejercicios[0]?.gruposSecundarios).toEqual(["biceps"])
    expect(respuesta.text).not.toContain("Plantilla")
    expect(respuesta.text).not.toContain(entorno.ids.cliente!)
  })

  it("acota las fuentes y devuelve un máximo de 24 movimientos, incluso con un patrón grande", async () => {
    const ids = Array.from({ length: 27 }, () => randomUUID())
    await entorno.prisma.ejercicio.createMany({
      data: ids.map((id, i) => ({
        id,
        nombre: PREFIJO + "-" + i,
        nombreNormalizado: PREFIJO + "-" + String(i).padStart(2, "0"),
        grupoPrincipal: "espalda" as const,
        instrucciones: "Prueba",
      })),
    })
    await entorno.prisma.rutinaGuardada.createMany({
      data: Array.from({ length: 13 }, (_, i) => ({
        nombre: "Rutina " + i,
        creadorId: entorno.ids.entrenador!,
        patron: patron(i === 0 ? [ids[26]!] : ids.slice(0, 26)),
        actualizadoEn: new Date(Date.UTC(2040, 0, i + 1)),
      })),
    })
    const respuesta = await leer().expect(200)
    const indice = IndiceEjerciciosSchema.parse(respuesta.body)
    expect(indice.total).toBe(24)
    expect(indice.ejercicios.map((e) => e.id)).toEqual(ids.slice(0, 24))
  })
})
