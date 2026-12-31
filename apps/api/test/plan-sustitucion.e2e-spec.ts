import request from "supertest"
import { randomUUID } from "node:crypto"
import {
  CoincidenciasDePlanSchema,
  ListadoNovedadesSchema,
  ListadoSesionesSchema,
  PlanAsignadoSchema,
  PlanConPatronSchema,
  PlanVigenteRespuestaSchema,
  SesionEntrenadorSchema,
  type AsignarPlan,
} from "@alpha-omega/shared"
import { fechaSql, lunesDeSemana, sumarDias } from "../src/agenda/fechas.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

const HOY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date())
const ESTA = lunesDeSemana(HOY)
const SIGUIENTE = sumarDias(ESTA, 7)

describe("Publicar un plan cuando ya hay otro", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  beforeEach(async () => {
    entorno = await entornoEntrenamiento("sustitucion")
  })
  afterEach(async () => {
    await entorno?.cerrar()
  })

  const http = () => request(entorno.app.getHttpServer())
  const base = () => `/entrenamiento/clientes/${entorno.ids.cliente}`
  const publicar = async (datos: Partial<AsignarPlan>) => {
    const r = await http()
      .post(`${base()}/planes`)
      .set(entorno.como("entrenador"))
      .send({ ...entorno.plan(), semanaInicial: SIGUIENTE, ...datos })
      .expect(201)
    return PlanAsignadoSchema.parse(r.body)
  }
  const consultar = async (semana: string, semanas: number) => {
    const r = await http()
      .get(`${base()}/coincidencias?semana=${semana}&semanas=${semanas}`)
      .set(entorno.como("entrenador"))
      .expect(200)
    return CoincidenciasDePlanSchema.parse(r.body).planes
  }
  const nombres = async (semana: string) => {
    const r = await http()
      .get(`${base()}/sesiones?semana=${semana}`)
      .set(entorno.como("cliente"))
      .expect(200)
    return ListadoSesionesSchema.parse(r.body).sesiones.map((s) => s.agenda.id)
  }

  it("cuenta lo que queda sin empezar y solo de los planes que comparten semanas", async () => {
    const largo = await publicar({ nombre: "Largo", semanas: 4 })
    await publicar({ nombre: "Lejano", semanaInicial: sumarDias(SIGUIENTE, 70) })
    expect(await consultar(SIGUIENTE, 2)).toEqual([
      { id: largo.id, nombre: "Largo", sesiones: 4, hasta: sumarDias(SIGUIENTE, 21) },
    ])
    expect((await consultar(sumarDias(SIGUIENTE, 14), 1))[0]?.sesiones).toBe(2)
    expect(await consultar(sumarDias(SIGUIENTE, 35), 2)).toEqual([])
    for (const rol of ["cliente", "nutricionista", "empleado"])
      await http()
        .get(`${base()}/coincidencias?semana=${SIGUIENTE}&semanas=1`)
        .set(entorno.como(rol))
        .expect(403)
  })

  it("sin elegirlo conserva los dos planes, como hasta ahora", async () => {
    const primero = await publicar({ semanas: 2 })
    const segundo = await publicar({ semanas: 2 })
    expect((await nombres(SIGUIENTE)).sort()).toEqual(
      [primero.sesiones[0]!.agenda.id, segundo.sesiones[0]!.agenda.id].sort(),
    )
  })

  it("al sustituir retira lo que falta del anterior desde la semana de inicio", async () => {
    const { prisma, como } = entorno
    const anterior = await publicar({ nombre: "Anterior", semanas: 4 })
    const [s1, s2, s3, s4] = anterior.sesiones.map((s) => s.agenda.id)
    // Moverla deja un cambio de fecha, y ese cambio, un aviso: también se retiran.
    await http()
      .patch(`/agenda/sesiones/${s3}/fecha`)
      .set(como("entrenador"))
      .send({ fecha: sumarDias(SIGUIENTE, 15), revision: 0 })
      .expect(200)

    const datos = { nombre: "Nuevo", semanaInicial: sumarDias(SIGUIENTE, 7), semanas: 1 }
    const nuevo = await publicar({ ...datos, sustituir: true })

    expect(await nombres(SIGUIENTE)).toEqual([s1])
    expect(await nombres(sumarDias(SIGUIENTE, 7))).toEqual([nuevo.sesiones[0]!.agenda.id])
    // El plan anterior termina aquí: no reaparece cuando acaba el nuevo.
    expect(await nombres(sumarDias(SIGUIENTE, 14))).toEqual([])
    const quedan = await prisma.sesionProgramada.count({ where: { id: { in: [s2!, s3!, s4!] } } })
    expect(quedan).toBe(0)

    const vigente = async (semana: string) => {
      const r = await http().get(`${base()}/plan?semana=${semana}`).set(como("cliente")).expect(200)
      return PlanVigenteRespuestaSchema.parse(r.body).plan?.nombre ?? null
    }
    expect(await vigente(SIGUIENTE)).toBe("Anterior")
    expect(await vigente(sumarDias(SIGUIENTE, 7))).toBe("Nuevo")
    expect(await vigente(sumarDias(SIGUIENTE, 14))).toBeNull()
  })

  it("nunca retira lo empezado, lo comentado, lo que tiene una molestia ni lo de hoy", async () => {
    const { prisma, ids } = entorno
    const anterior = await publicar({ nombre: "Anterior", semanaInicial: ESTA, semanas: 6 })
    const id = anterior.sesiones.map((s) => s.agenda.id)
    await prisma.sesionProgramada.update({
      where: { id: id[0]! },
      data: { fechaActual: fechaSql(HOY) },
    })
    await prisma.sesionEntrenamiento.update({
      where: { id: id[1]! },
      data: { iniciada: true, revisionBorrador: 1, borrador: {} },
    })
    await prisma.comentarioSesion.create({
      data: {
        sesionId: id[2]!,
        clienteId: ids.cliente!,
        autorId: ids.cliente!,
        operacionId: randomUUID(),
        texto: "¿Puedo cambiarla?",
      },
    })
    await prisma.molestia.create({
      data: {
        clienteId: ids.cliente!,
        sesionId: id[3]!,
        zona: "hombro",
        intensidad: 3,
        operacionId: randomUUID(),
      },
    })
    await publicar({ nombre: "Nuevo", semanaInicial: ESTA, semanas: 6, sustituir: true })
    const quedan = await prisma.sesionEntrenamiento.findMany({
      where: { planId: anterior.id },
      select: { id: true },
    })
    expect(quedan.map((s) => s.id).sort()).toEqual(id.slice(0, 4).sort())
  })

  it("si alguien empieza la sesión mientras se publica, la sesión se queda", async () => {
    const { prisma } = entorno
    const anterior = await publicar({ nombre: "Anterior", semanas: 2 })
    const [empezada, libre] = anterior.sesiones.map((s) => s.agenda.id)
    let publicacion: Promise<unknown> = Promise.resolve()
    await prisma.$transaction(async (tx) => {
      await tx.sesionEntrenamiento.update({
        where: { id: empezada! },
        data: { iniciada: true, revisionBorrador: 1, borrador: {} },
      })
      publicacion = publicar({ nombre: "Nuevo", semanas: 2, sustituir: true })
      // Tiempo para que la publicación llegue al bloqueo antes de confirmar este cambio.
      await new Promise((listo) => setTimeout(listo, 1500))
    })
    await publicacion
    const quedan = await prisma.sesionEntrenamiento.findMany({
      where: { id: { in: [empezada!, libre!] } },
      select: { id: true, iniciada: true },
    })
    expect(quedan).toEqual([{ id: empezada, iniciada: true }])
  })

  it("no toca los planes de otra persona y repetir la petición no retira nada más", async () => {
    const { prisma, como, ids } = entorno
    const ajeno = await http()
      .post(`/entrenamiento/clientes/${ids.otro}/planes`)
      .set(como("entrenador"))
      .send({ ...entorno.plan(), semanaInicial: SIGUIENTE })
      .expect(201)
    const datos = { ...entorno.plan(), semanaInicial: SIGUIENTE, sustituir: true as const }
    const primera = await publicar(datos)
    const posterior = await publicar({ nombre: "Posterior" })
    expect(await publicar(datos)).toEqual(primera)
    const total = (planId: string) => prisma.sesionEntrenamiento.count({ where: { planId } })
    expect(await total(PlanAsignadoSchema.parse(ajeno.body).id)).toBe(1)
    expect(await total(posterior.id)).toBe(1)
  })

  it("devuelve el plan con su semana tipo solo al entrenador", async () => {
    const datos = { ...entorno.plan(), nombre: "Base", semanaInicial: SIGUIENTE, semanas: 3 }
    const { id } = await publicar(datos)
    const r = await http().get(`/entrenamiento/planes/${id}`).set(entorno.como("entrenador"))
    const plan = PlanConPatronSchema.parse(r.body)
    expect(plan).toMatchObject({ id, nombre: "Base", semanas: 3, clienteId: entorno.ids.cliente })
    expect(plan.patron).toEqual(datos.patron)
    await http().get(`/entrenamiento/planes/${id}`).set(entorno.como("cliente")).expect(403)
    await http()
      .get(`/entrenamiento/planes/${randomUUID()}`)
      .set(entorno.como("entrenador"))
      .expect(404)
  })

  it("avisa al cliente una vez por plan y de los ajustes hechos después de leerlo", async () => {
    const { como, ids } = entorno
    const { sesiones } = await publicar({ nombre: "Con aviso", semanas: 2 })
    const sesionId = sesiones[0]!.agenda.id
    const avisos = async () => {
      const r = await http().get(`${base()}/novedades`).set(como("cliente")).expect(200)
      return ListadoNovedadesSchema.parse(r.body).novedades
    }
    const ajustar = async () => {
      const leida = await http().get(`/entrenamiento/sesiones/${sesionId}`).set(como("entrenador"))
      const { prescripcion, revisionPrescripcion } = SesionEntrenadorSchema.parse(leida.body)
      await http()
        .patch(`/entrenamiento/sesiones/${sesionId}/prescripcion`)
        .set(como("entrenador"))
        .send({
          nombre: prescripcion.nombre,
          revisionPrescripcion,
          ejercicios: prescripcion.ejercicios.map(({ nombre: _, ...ejercicio }) => ejercicio),
        })
        .expect(200)
    }
    await ajustar()
    const [plan, ...resto] = await avisos()
    expect(resto).toEqual([])
    expect(plan).toMatchObject({ tipo: "plan_publicado", sesionId, autor: { id: ids.entrenador } })
    await http()
      .post(`/entrenamiento/sesiones/${sesionId}/novedades/leidas`)
      .set(como("cliente"))
      .send({ novedadIds: [plan!.id] })
      .expect(200)
    await ajustar()
    await ajustar()
    expect((await avisos()).map((n) => n.tipo)).toEqual(["sesion_ajustada", "plan_publicado"])
  })
})
