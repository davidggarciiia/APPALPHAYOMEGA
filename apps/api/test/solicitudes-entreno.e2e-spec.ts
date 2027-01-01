import request from "supertest"
import { randomUUID } from "node:crypto"
import {
  ListadoAvisosReservaSchema,
  ListadoHuecosSchema,
  ListadoSolicitudesEntrenoSchema,
  MisBonosSchema,
  ReservaSchema,
  SolicitudEntrenoSchema,
  type ServicioConBono,
  type SolicitudEntreno,
} from "@alpha-omega/shared"
import { hoyEnMadrid, sumarDias } from "../src/agenda/fechas.js"
import { entornoEntrenamiento } from "./entrenamiento-ayuda.js"

describe("Entrenos personales que pide el cliente", () => {
  let entorno: Awaited<ReturnType<typeof entornoEntrenamiento>>
  const dia = (n: number) => sumarDias(hoyEnMadrid(), n)

  const limpiar = async (prisma: typeof entorno.prisma, ids: string[]) => {
    const clienteId = { in: ids }
    await prisma.solicitudEntreno.deleteMany({ where: { clienteId } })
    const reservas = { OR: [{ clienteId }, { entrenadorId: clienteId }] }
    await prisma.avisoReserva.deleteMany({ where: { reserva: reservas } })
    await prisma.reserva.deleteMany({ where: reservas })
    await prisma.movimientoBono.deleteMany({
      where: { OR: [{ clienteId }, { autorId: clienteId }] },
    })
    await prisma.seguimientoBonos.deleteMany({
      where: { OR: [{ clienteId }, { autorId: clienteId }] },
    })
    await prisma.huecoDisponibilidad.deleteMany({ where: { entrenadorId: clienteId } })
    await prisma.aperturaDisponibilidad.deleteMany({ where: { entrenadorId: clienteId } })
  }
  beforeAll(async () => {
    entorno = await entornoEntrenamiento("solicitudes-entreno", limpiar)
  })
  beforeEach(() => limpiar(entorno.prisma, Object.values(entorno.ids)))
  afterAll(async () => {
    await entorno?.cerrar()
  })

  const http = () => request(entorno.app.getHttpServer())
  const como = (rol = "entrenador") => entorno.como(rol)
  const cargar = (
    creditos: number,
    clienteId = entorno.ids.cliente!,
    servicio: ServicioConBono = "entrenoPersonal",
  ) =>
    http()
      .post(`/bonos/clientes/${clienteId}/cargas`)
      .set(como())
      .send({ operacionId: randomUUID(), servicio, creditos })
      .expect(201)
  const pedir = (datos: object = {}, rol = "cliente") =>
    http()
      .post("/solicitudes-entreno")
      .set(como(rol))
      .send({ operacionId: randomUUID(), fecha: dia(3), franja: "tarde", ...datos })
  const pedida = async (datos: object = {}): Promise<SolicitudEntreno> =>
    SolicitudEntrenoSchema.parse((await pedir(datos).expect(201)).body)
  const aceptar = (id: string, datos: object = {}) =>
    http()
      .patch(`/solicitudes-entreno/${id}/aceptacion`)
      .set(como())
      .send({ fecha: dia(3), horaInicio: "18:00", ...datos })
  const aceptada = async (datos: object = {}) =>
    ReservaSchema.parse((await aceptar((await pedida()).id, datos).expect(200)).body)
  const mover = (id: string, datos: object) =>
    http().patch(`/reservas/${id}/horario`).set(como()).send(datos)
  const mias = async (servicio: ServicioConBono = "entrenoPersonal", rol = "cliente") => {
    const { bonos, solicitudes } = MisBonosSchema.parse(
      (await http().get("/solicitudes-entreno/mias").set(como(rol)).expect(200)).body,
    )
    return { ...bonos.find((b) => b.servicio === servicio)!, solicitudes }
  }
  const pendientes = async () =>
    ListadoSolicitudesEntrenoSchema.parse(
      (await http().get("/solicitudes-entreno").set(como()).expect(200)).body,
    )
  const abrir = async (horaInicio: string, fecha = dia(3)) =>
    ListadoHuecosSchema.parse(
      (
        await http()
          .post("/disponibilidad/huecos")
          .set(como())
          .send({
            operacionId: randomUUID(),
            fecha,
            horaInicio,
            servicios: ["entrenoPersonal"],
          })
          .expect(201)
      ).body,
    ).huecos[0]!
  const estadoDelHueco = async (id: string) =>
    (await entorno.prisma.huecoDisponibilidad.findUniqueOrThrow({ where: { id } })).estado

  it("pedir no gasta saldo ni crea una cita; el entrenador la recibe con lo que necesita", async () => {
    await cargar(2)
    const solicitud = await pedida({ nota: "  Después de las siete  " })
    expect(solicitud).toMatchObject({
      estado: "pendiente",
      franja: "tarde",
      nota: "Después de las siete",
      reservaId: null,
    })
    expect(await mias()).toMatchObject({ disponibles: 2, esteMes: 0, solicitudes: [solicitud] })
    expect(await entorno.prisma.reserva.count({ where: { clienteId: solicitud.clienteId } })).toBe(
      0,
    )
    const lista = await pendientes()
    expect(lista.total).toBe(1)
    expect(lista.solicitudes[0]).toMatchObject({ id: solicitud.id, disponibles: 2 })
    expect(lista.solicitudes[0]!.nombre).not.toBe("")
  })

  it("no deja pedir más entrenos de los que quedan, ni a la vez", async () => {
    expect((await pedir().expect(409)).body.message).toBe("No te quedan entrenos personales")
    await cargar(1)
    const respuestas = await Promise.all([pedir(), pedir(), pedir()])
    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409, 409])
    expect((await mias()).solicitudes).toHaveLength(1)
  })

  it("repetir la misma petición no la duplica y cambiarla se rechaza", async () => {
    await cargar(3)
    const operacionId = randomUUID()
    const primera = await pedida({ operacionId })
    expect(await pedida({ operacionId })).toEqual(primera)
    await pedir({ operacionId, franja: "manana" }).expect(409)
    expect((await mias()).solicitudes).toHaveLength(1)
  })

  it("solo admite días de hoy en adelante y con un límite", async () => {
    await cargar(5)
    await pedir({ fecha: dia(-1) }).expect(400)
    await pedir({ fecha: dia(61) }).expect(400)
    await pedir({ fecha: dia(0) }).expect(201)
    await pedir({ fecha: dia(60) }).expect(201)
  })

  it("aceptar crea la cita, gasta un crédito, avisa al cliente y es idempotente", async () => {
    await cargar(1)
    const { id } = await pedida()
    const cita = ReservaSchema.parse((await aceptar(id).expect(200)).body)
    expect(cita).toMatchObject({
      fecha: dia(3),
      horaInicio: "18:00",
      duracionMinutos: 60,
      estado: "confirmada",
      cantidadConsumida: 1,
    })
    expect((await aceptar(id).expect(200)).body).toEqual(cita)
    await aceptar(id, { horaInicio: "19:00" }).expect(409)
    const actual = await mias()
    expect(actual.disponibles).toBe(0)
    expect(actual.solicitudes[0]).toMatchObject({ estado: "aceptada", reservaId: cita.id })
    expect((await pendientes()).total).toBe(0)
    const avisos = ListadoAvisosReservaSchema.parse(
      (await http().get(`/reservas/clientes/${cita.clienteId}/avisos`).set(como("cliente"))).body,
    )
    expect(avisos.avisos.map((a) => a.tipo)).toEqual(["asignada"])
  })

  it("nunca solapa dos citas, aunque se acepten a la vez", async () => {
    await cargar(3)
    const ids = [await pedida(), await pedida(), await pedida()].map((s) => s.id)
    const horas = ["18:00", "18:30", "17:30"]
    const respuestas = await Promise.all(ids.map((id, i) => aceptar(id, { horaInicio: horas[i] })))
    // 17:30 y 18:30 caben juntas; las 18:00 no cabe con ninguna de las dos.
    const hechas = horas.filter((_, i) => respuestas[i]!.status === 200)
    expect(respuestas.every((r) => r.status === 200 || r.status === 409)).toBe(true)
    expect([["18:00"], ["18:30", "17:30"]]).toContainEqual(hechas)
    expect((await mias()).disponibles).toBe(3 - hechas.length)
    expect((await pendientes()).total).toBe(3 - hechas.length)
  })

  it("usa el hueco que ya se ofrecía a esa hora y lo devuelve al cancelar", async () => {
    await cargar(1)
    const hueco = await abrir("18:00")
    const cita = await aceptada()
    expect(cita.huecoId).toBe(hueco.id)
    expect(await estadoDelHueco(hueco.id)).toBe("reservado")
    await http()
      .patch(`/reservas/${cita.id}/cancelacion`)
      .set(como())
      .send({ devolver: true })
      .expect(200)
    expect(await estadoDelHueco(hueco.id)).toBe("libre")
  })

  it("deja de ofrecer el hueco libre que la cita solo pisa en parte", async () => {
    await cargar(1)
    const hueco = await abrir("18:30")
    const cita = await aceptada()
    expect(cita.huecoId).not.toBe(hueco.id)
    expect(await estadoDelHueco(hueco.id)).toBe("cerrado")
  })

  it("no acepta ni mueve a una hora de hoy que ya ha pasado, y no cobra", async () => {
    await cargar(2)
    const pasada = { fecha: dia(0), horaInicio: "00:00" }
    await aceptar((await pedida()).id, pasada).expect(400)
    expect((await mias()).disponibles).toBe(2)
    await mover((await aceptada()).id, pasada).expect(400)
  })

  it("el masaje deportivo se pide igual y gasta solo de su bono", async () => {
    await cargar(1)
    await pedir({ servicio: "masajeDeportivo" }).expect(409)
    await cargar(1, undefined, "masajeDeportivo")
    const masaje = await pedida({ servicio: "masajeDeportivo" })
    expect(masaje.servicio).toBe("masajeDeportivo")
    // Cada servicio cuenta sus propias solicitudes.
    await pedir({ servicio: "masajeDeportivo" }).expect(409)
    await pedida()
    expect((await pendientes()).solicitudes).toMatchObject([
      { servicio: "masajeDeportivo", disponibles: 1 },
      { servicio: "entrenoPersonal", disponibles: 1 },
    ])

    const cita = ReservaSchema.parse((await aceptar(masaje.id).expect(200)).body)
    expect(cita).toMatchObject({ servicio: "masajeDeportivo", cantidadConsumida: 1, mesCupo: null })
    expect((await mias("masajeDeportivo")).disponibles).toBe(0)
    expect((await mias()).disponibles).toBe(1)
    const cambiada = await mover(cita.id, { fecha: dia(4), horaInicio: "10:00" }).expect(200)
    expect(cambiada.body.servicio).toBe("masajeDeportivo")
    await http()
      .patch(`/reservas/${cita.id}/cancelacion`)
      .set(como())
      .send({ devolver: true })
      .expect(200)
    expect((await mias("masajeDeportivo")).disponibles).toBe(1)
    await pedir({ servicio: "seguimiento" }).expect(400)
  })

  it("si mientras tanto se queda sin saldo, aceptar no hace nada", async () => {
    await cargar(1)
    const { id } = await pedida()
    await http()
      .post(`/bonos/clientes/${entorno.ids.cliente}/ajustes`)
      .set(como())
      .send({
        operacionId: randomUUID(),
        servicio: "entrenoPersonal",
        creditos: -1,
        motivo: "Error al cargar",
      })
      .expect(201)
    await aceptar(id).expect(409)
    expect((await mias()).solicitudes[0]!.estado).toBe("pendiente")
    expect(
      await entorno.prisma.huecoDisponibilidad.count({
        where: { entrenadorId: entorno.ids.entrenador },
      }),
    ).toBe(0)
  })

  it("rechazar responde al cliente sin gastar y una solicitud resuelta no cambia", async () => {
    await cargar(1)
    const { id } = await pedida()
    const rechazar = (respuesta: string | null) =>
      http().patch(`/solicitudes-entreno/${id}/rechazo`).set(como()).send({ respuesta })
    await rechazar("Ese día no puedo, ¿el jueves?").expect(200)
    await rechazar("Ese día no puedo, ¿el jueves?").expect(200)
    await rechazar("Otra cosa").expect(409)
    await aceptar(id).expect(409)
    const actual = await mias()
    expect(actual.disponibles).toBe(1)
    expect(actual.solicitudes[0]).toMatchObject({
      estado: "rechazada",
      respuesta: "Ese día no puedo, ¿el jueves?",
    })
    await pedir().expect(201)
  })

  it("el cliente retira la suya mientras no tenga respuesta", async () => {
    await cargar(2)
    const { id } = await pedida()
    const retirar = (rol = "cliente") =>
      http().patch(`/solicitudes-entreno/${id}/retirada`).set(como(rol))
    await retirar("otro").expect(404)
    await retirar().expect(200)
    await retirar().expect(200)
    await aceptar(id).expect(409)
    const otra = await pedida()
    await aceptar(otra.id).expect(200)
    await http().patch(`/solicitudes-entreno/${otra.id}/retirada`).set(como("cliente")).expect(409)
  })

  it("cada rol hace solo lo suyo y nadie ve lo de otro cliente", async () => {
    await cargar(1)
    const { id } = await pedida()
    expect((await mias("entrenoPersonal", "otro")).solicitudes).toEqual([])
    await http().get("/solicitudes-entreno").set(como("cliente")).expect(403)
    await http().get("/solicitudes-entreno/mias").set(como()).expect(403)
    await pedir({}, "entrenador").expect(403)
    await http()
      .patch(`/solicitudes-entreno/${id}/aceptacion`)
      .set(como("cliente"))
      .send({ fecha: dia(3), horaInicio: "18:00" })
      .expect(403)
    await http()
      .patch(`/solicitudes-entreno/${id}/rechazo`)
      .set(como("cliente"))
      .send({})
      .expect(403)
    await http().get("/solicitudes-entreno").set(como("nutricionista")).expect(403)
    await http().get("/solicitudes-entreno").expect(401)
  })

  it("cambiar la hora mueve la cita, conserva el saldo, avisa y libera la anterior", async () => {
    await cargar(1)
    const ofrecido = await abrir("18:00")
    const cita = ReservaSchema.parse(
      (
        await http()
          .post("/reservas")
          .set(como())
          .send({
            operacionId: randomUUID(),
            huecoId: ofrecido.id,
            clienteId: entorno.ids.cliente,
            servicio: "entrenoPersonal",
          })
          .expect(201)
      ).body,
    )
    const movida = ReservaSchema.parse(
      (await mover(cita.id, { fecha: dia(4), horaInicio: "10:00" }).expect(200)).body,
    )
    expect(movida).toMatchObject({
      id: cita.id,
      fecha: dia(4),
      horaInicio: "10:00",
      duracionMinutos: 60,
      estado: "confirmada",
    })
    expect((await mias()).disponibles).toBe(0)
    expect(await estadoDelHueco(cita.huecoId)).toBe("libre")
    expect(await estadoDelHueco(movida.huecoId)).toBe("reservado")
    const avisos = async () =>
      ListadoAvisosReservaSchema.parse(
        (await http().get(`/reservas/clientes/${cita.clienteId}/avisos`).set(como("cliente"))).body,
      ).avisos
    const cambio = (await avisos()).find((a) => a.tipo === "cambiada")!
    expect(cambio).toMatchObject({ fecha: dia(4), horaInicio: "10:00", leidaEn: null })
    await http().patch(`/reservas/avisos/${cambio.id}/lectura`).set(como("cliente")).expect(200)
    // Un segundo cambio vuelve a avisar sobre el mismo aviso.
    await mover(cita.id, { fecha: dia(4), horaInicio: "10:30" }).expect(200)
    const segundo = (await avisos()).filter((a) => a.tipo === "cambiada")
    expect(segundo).toHaveLength(1)
    expect(segundo[0]).toMatchObject({ horaInicio: "10:30", leidaEn: null })
    // Nadie ofreció las diez: se hizo a la medida de la cita y se cierra con ella.
    expect(await estadoDelHueco(movida.huecoId)).toBe("cerrado")
  })

  it("la hora que deja no se vuelve a ofrecer si la nueva la pisa", async () => {
    await cargar(1)
    const ofrecido = await abrir("18:00")
    const { body: cita } = await http()
      .post("/reservas")
      .set(como())
      .send({
        operacionId: randomUUID(),
        huecoId: ofrecido.id,
        clienteId: entorno.ids.cliente,
        servicio: "entrenoPersonal",
      })
      .expect(201)
    await mover(cita.id, { fecha: dia(3), horaInicio: "18:30" }).expect(200)
    expect(await estadoDelHueco(ofrecido.id)).toBe("cerrado")
  })

  it("cancelar una cita nacida de una solicitud no deja un hueco que nadie abrió", async () => {
    await cargar(1)
    const cita = await aceptada()
    await http()
      .patch(`/reservas/${cita.id}/cancelacion`)
      .set(como())
      .send({ devolver: true })
      .expect(200)
    expect(await estadoDelHueco(cita.huecoId)).toBe("cerrado")
    expect((await mias()).disponibles).toBe(1)
  })

  it("no mueve una cita encima de otra, ni una cancelada, ni una con asistencia", async () => {
    await cargar(2)
    const una = await aceptada()
    const otra = await aceptada({ horaInicio: "20:00" })
    await mover(otra.id, { fecha: dia(3), horaInicio: "18:30" }).expect(409)
    await mover(otra.id, { fecha: dia(-1), horaInicio: "18:30" }).expect(400)
    await mover(otra.id, { fecha: dia(3), horaInicio: "20:00" }).expect(200)
    await http()
      .patch(`/reservas/${una.id}/cancelacion`)
      .set(como())
      .send({ devolver: true })
      .expect(200)
    await mover(una.id, { fecha: dia(5), horaInicio: "10:00" }).expect(409)
    await http()
      .patch(`/reservas/${otra.id}/asistencia`)
      .set(como())
      .send({ asistio: true })
      .expect(200)
    await mover(otra.id, { fecha: dia(5), horaInicio: "10:00" }).expect(409)
    await http()
      .patch(`/reservas/${otra.id}/horario`)
      .set(como("cliente"))
      .send({ fecha: dia(5), horaInicio: "10:00" })
      .expect(403)
  })

  it("mover, asignar y cancelar a la vez nunca se bloquean entre sí", async () => {
    await cargar(6)
    const citas = [await aceptada(), await aceptada({ horaInicio: "20:00" })]
    const libre = await abrir("12:00", dia(4))
    const respuestas = await Promise.all([
      mover(citas[0]!.id, { fecha: dia(4), horaInicio: "12:30" }),
      http().post("/reservas").set(como()).send({
        operacionId: randomUUID(),
        huecoId: libre.id,
        clienteId: entorno.ids.cliente,
        servicio: "entrenoPersonal",
      }),
      http().patch(`/reservas/${citas[1]!.id}/cancelacion`).set(como()).send({ devolver: true }),
      mover(citas[1]!.id, { fecha: dia(4), horaInicio: "13:30" }),
    ])
    for (const { status } of respuestas) expect([200, 201, 409]).toContain(status)
  })
})
