import { randomUUID } from "node:crypto"
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import type { HuecoDisponibilidad as FilaHueco, Prisma } from "@prisma/client"
import {
  AvisoReservaSchema,
  ReservaSchema,
  type AsignarReserva,
  type AvisoReserva,
  type CambiarHorarioReserva,
  type CancelarReserva,
  type ConsultarAvisosReserva,
  type ConsultarReservas,
  type ListadoAvisosReserva,
  type ListadoReservas,
  type MarcarAsistenciaReserva,
  type Reserva,
} from "@alpha-omega/shared"
import { fechaSql, hoyEnMadrid } from "../agenda/fechas.js"
import { BonosService } from "../bonos/bonos.service.js"
import { SERVICIO_EN_FRASE } from "../bonos/nombres.js"
import { inicioEnMadrid } from "../disponibilidad/horario.js"
import { conflicto, esCodigoPrisma, invalida } from "../entrenamiento/documentos.js"
import { AlcanceClienteService } from "../identity/alcance-cliente.service.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { PrismaService } from "../prisma/prisma.service.js"

type FilaReserva = Prisma.ReservaGetPayload<{ include: { hueco: true } }>
type FilaAviso = Prisma.AvisoReservaGetPayload<{
  include: { reserva: { include: { hueco: true } } }
}>
function publica(fila: FilaReserva): Reserva {
  return ReservaSchema.parse({
    id: fila.id,
    huecoId: fila.huecoId,
    clienteId: fila.clienteId,
    entrenadorId: fila.entrenadorId,
    servicio: fila.servicio,
    fecha: fila.hueco.fecha.toISOString().slice(0, 10),
    horaInicio: fila.hueco.horaInicio,
    inicioEn: fila.hueco.inicioEn.toISOString(),
    finEn: fila.hueco.finEn.toISOString(),
    duracionMinutos: fila.hueco.duracionMinutos,
    cantidadConsumida: fila.cantidadConsumida,
    mesCupo: fila.mesCupo,
    estado: fila.estado,
    creadaEn: fila.creadaEn.toISOString(),
    canceladaEn: fila.canceladaEn?.toISOString() ?? null,
    devuelto: fila.devuelto,
    asistio: fila.asistio,
    asistenciaEn: fila.asistenciaEn?.toISOString() ?? null,
  })
}
function avisoPublico(fila: FilaAviso): AvisoReserva {
  return AvisoReservaSchema.parse({
    id: fila.id,
    reservaId: fila.reservaId,
    clienteId: fila.reserva.clienteId,
    tipo: fila.tipo,
    servicio: fila.reserva.servicio,
    fecha: fila.reserva.hueco.fecha.toISOString().slice(0, 10),
    horaInicio: fila.reserva.hueco.horaInicio,
    duracionMinutos: fila.reserva.hueco.duracionMinutos,
    creadaEn: fila.creadaEn.toISOString(),
    leidaEn: fila.leidaEn?.toISOString() ?? null,
  })
}

@Injectable()
export class ReservasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bonos: BonosService,
    private readonly alcance: AlcanceClienteService,
  ) {}

  private entrenador(actor: IdentidadVerificada): void {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
  }
  private async cliente(actor: IdentidadVerificada, clienteId: string): Promise<void> {
    if (actor.rol !== "cliente" && actor.rol !== "entrenador") throw new ForbiddenException()
    if (
      !(await this.alcance.puedeAcceder(actor, clienteId)) ||
      !(await this.prisma.usuario.findFirst({
        where: { id: clienteId, rol: "cliente" },
        select: { id: true },
      }))
    )
      throw new NotFoundException("Reservas no disponibles")
  }
  private repetir(fila: FilaReserva, datos: AsignarReserva): Reserva {
    if (
      fila.huecoId !== datos.huecoId ||
      fila.clienteId !== datos.clienteId ||
      fila.servicio !== datos.servicio
    )
      throw conflicto("operacion_incompatible", "Esta operación ya se usó para otra reserva")
    return publica(fila)
  }

  async asignar(actor: IdentidadVerificada, datos: AsignarReserva): Promise<Reserva> {
    this.entrenador(actor)
    const clave = { entrenadorId: actor.sub, operacionId: datos.operacionId }
    try {
      return await this.prisma.$transaction(async (tx) => {
        // El cierre y cualquier asignación usan el mismo candado, antes del saldo.
        await tx.$queryRaw`SELECT "id" FROM "huecos_disponibilidad" WHERE "id" = ${datos.huecoId} AND "entrenadorId" = ${actor.sub} FOR UPDATE`
        const anterior = await tx.reserva.findUnique({
          where: { entrenadorId_operacionId: clave },
          include: { hueco: true },
        })
        if (anterior) return this.repetir(anterior, datos)
        const hueco = await tx.huecoDisponibilidad.findFirst({
          where: { id: datos.huecoId, entrenadorId: actor.sub },
        })
        if (!hueco) throw new NotFoundException("Hueco no encontrado")
        return this.ocupar(tx, actor, hueco, datos)
      })
    } catch (error) {
      // Una clave puede competir entre huecos diferentes; el índice revierte todo el perdedor.
      if (esCodigoPrisma(error, "P2002")) {
        const anterior = await this.prisma.reserva.findUnique({
          where: { entrenadorId_operacionId: clave },
          include: { hueco: true },
        })
        if (anterior) return this.repetir(anterior, datos)
        throw conflicto("estado_incompatible", "El hueco ya está reservado")
      }
      throw error
    }
  }

  /** El hueco ya está bloqueado; aquí se comprueba el saldo, se descuenta y nace la cita. */
  private async ocupar(
    tx: Prisma.TransactionClient,
    actor: IdentidadVerificada,
    hueco: FilaHueco,
    datos: Omit<AsignarReserva, "huecoId">,
  ): Promise<Reserva> {
    if (hueco.estado !== "libre")
      throw conflicto("estado_incompatible", "El hueco ya no está libre")
    if (!hueco.servicios.includes(datos.servicio))
      throw conflicto("estado_incompatible", "El hueco no admite este servicio")
    const mes = hueco.fecha.toISOString().slice(0, 7)
    const saldo = await this.bonos.prepararReserva(tx, actor, datos.clienteId, mes)
    const cantidad = datos.servicio === "seguimiento" ? hueco.duracionMinutos : 1
    const bono = saldo.saldos.find((s) => s.servicio === datos.servicio)
    if (bono && bono.creditos < cantidad)
      throw conflicto(
        "estado_incompatible",
        `El cliente no tiene créditos suficientes de ${SERVICIO_EN_FRASE[bono.servicio].uno}`,
      )
    if (datos.servicio === "seguimiento" && !saldo.seguimiento.activo)
      throw conflicto("estado_incompatible", "El cliente no tiene seguimiento activo")
    if (datos.servicio === "seguimiento" && saldo.seguimiento.minutosDisponibles < cantidad)
      throw conflicto(
        "estado_incompatible",
        "El cliente no tiene minutos suficientes en el cupo del mes de la cita",
      )
    const mesCupo = datos.servicio === "seguimiento" ? mes : null
    const consumo = await tx.movimientoBono.create({
      data: {
        clienteId: datos.clienteId,
        autorId: actor.sub,
        servicio: datos.servicio,
        tipo: "consumo",
        cantidad: -cantidad,
        mes: mesCupo,
        nota: `Reserva del ${hueco.fecha.toISOString().slice(0, 10)} a las ${hueco.horaInicio}`,
      },
    })
    const reserva = await tx.reserva.create({
      data: {
        ...datos,
        huecoId: hueco.id,
        entrenadorId: actor.sub,
        cantidadConsumida: cantidad,
        mesCupo,
        consumoId: consumo.id,
        avisos: { create: { tipo: "asignada" } },
      },
      include: { hueco: true },
    })
    await tx.huecoDisponibilidad.update({ where: { id: hueco.id }, data: { estado: "reservado" } })
    return publica(reserva)
  }

  async leer(tx: Prisma.TransactionClient, id: string): Promise<Reserva> {
    return publica(await tx.reserva.findUniqueOrThrow({ where: { id }, include: { hueco: true } }))
  }

  /**
   * Un hueco a la medida de una cita. Otra cita a esa hora lo impide. Si el entrenador ya ofrecía
   * justo esa hora se usa su hueco; los demás libres que se pisen dejan de ofrecerse.
   */
  private async hacerSitio(
    tx: Prisma.TransactionClient,
    actor: IdentidadVerificada,
    horario: {
      fecha: string
      horaInicio: string
      duracionMinutos: number
      servicio: Reserva["servicio"]
      clienteId: string
    },
    salvo?: string,
  ): Promise<FilaHueco> {
    const { fecha, horaInicio, duracionMinutos, servicio, clienteId } = horario
    if (fecha < hoyEnMadrid()) throw invalida("Ese día ya ha pasado. Elige otro.")
    const inicioEn = inicioEnMadrid(fecha, horaInicio)
    if (inicioEn.getTime() <= Date.now()) throw invalida("Esa hora ya ha pasado. Elige otra.")
    const finEn = new Date(inicioEn.getTime() + duracionMinutos * 60_000)
    await this.bloquearAgenda(tx, actor)
    const pisados = await tx.$queryRaw<
      { id: string; estado: string }[]
    >`SELECT "id", "estado"::text AS "estado" FROM "huecos_disponibilidad"
      WHERE "entrenadorId" = ${actor.sub} AND "estado" <> 'cerrado'
        AND "inicioEn" < ${finEn} AND "finEn" > ${inicioEn}
      ORDER BY "id" FOR UPDATE`
    if (pisados.some((h) => h.estado === "reservado" && h.id !== salvo))
      throw conflicto("estado_incompatible", "Ya tienes otra cita a esa hora")
    const ofrecido = await tx.huecoDisponibilidad.findFirst({
      where: {
        id: { in: pisados.map((h) => h.id) },
        estado: "libre",
        inicioEn,
        finEn,
        servicios: { has: servicio },
      },
    })
    if (ofrecido) return ofrecido
    await tx.huecoDisponibilidad.updateMany({
      where: { id: { in: pisados.map((h) => h.id) }, estado: "libre" },
      data: { estado: "cerrado", cerradoEn: new Date() },
    })
    const apertura = await tx.aperturaDisponibilidad.create({
      data: {
        entrenadorId: actor.sub,
        operacionId: randomUUID(),
        peticion: {
          fecha,
          horaInicio,
          duracionMinutos,
          semanas: 1,
          servicios: [servicio],
          paraCliente: clienteId,
        },
        huecos: {
          create: {
            entrenadorId: actor.sub,
            fecha: fechaSql(fecha),
            horaInicio,
            inicioEn,
            finEn,
            duracionMinutos,
            servicios: [servicio],
          },
        },
      },
      include: { huecos: true },
    })
    return apertura.huecos[0]!
  }

  /**
   * La cita deja su hueco. El que abrió el entrenador se vuelve a ofrecer; el que se hizo a la
   * medida de la cita se cierra con ella, porque nadie ofreció nunca esa hora.
   */
  private async soltar(
    tx: Prisma.TransactionClient,
    hueco: Pick<FilaHueco, "id" | "aperturaId">,
    ofrecer = true,
  ): Promise<void> {
    const aMedida = await tx.aperturaDisponibilidad.count({
      where: { id: hueco.aperturaId, peticion: { path: ["paraCliente"], string_contains: "" } },
    })
    await tx.huecoDisponibilidad.update({
      where: { id: hueco.id },
      data:
        ofrecer && aMedida === 0
          ? { estado: "libre" }
          : { estado: "cerrado", cerradoEn: new Date() },
    })
  }

  /**
   * Espera a quien esté abriendo huecos o moviendo otra cita. Va siempre antes que los huecos, y
   * sin FOR UPDATE: asignar y cancelar apuntan al entrenador con el hueco ya en la mano.
   */
  private async bloquearAgenda(
    tx: Prisma.TransactionClient,
    actor: IdentidadVerificada,
  ): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "usuarios" WHERE "id" = ${actor.sub} FOR NO KEY UPDATE`
  }

  /** Una cita a la hora que se diga, sin haber abierto antes el hueco. */
  async crearEn(
    tx: Prisma.TransactionClient,
    actor: IdentidadVerificada,
    horario: { fecha: string; horaInicio: string; duracionMinutos: number },
    datos: Omit<AsignarReserva, "huecoId">,
  ): Promise<Reserva> {
    this.entrenador(actor)
    const hueco = await this.hacerSitio(tx, actor, {
      ...horario,
      servicio: datos.servicio,
      clienteId: datos.clienteId,
    })
    return this.ocupar(tx, actor, hueco, datos)
  }

  /** Mueve la cita sin tocar el saldo: ni devuelve ni vuelve a cobrar. */
  async cambiarHorario(
    actor: IdentidadVerificada,
    id: string,
    { fecha, horaInicio }: CambiarHorarioReserva,
  ): Promise<Reserva> {
    this.entrenador(actor)
    return this.prisma.$transaction(async (tx) => {
      await this.bloquearAgenda(tx, actor)
      const reserva = await this.bloquearReserva(tx, actor, id)
      const actual = publica(reserva)
      if (actual.estado === "cancelada")
        throw conflicto("estado_incompatible", "La reserva está cancelada")
      if (actual.fecha === fecha && actual.horaInicio === horaInicio) return actual
      if (actual.asistio !== null)
        throw conflicto("estado_incompatible", "La asistencia ya está marcada")
      if (actual.mesCupo !== null && actual.mesCupo !== fecha.slice(0, 7))
        throw conflicto(
          "estado_incompatible",
          "El seguimiento se descuenta del mes de la cita. Para pasarla a otro mes, cancélala y crea otra.",
        )
      const anterior = reserva.hueco
      const nuevo = await this.hacerSitio(
        tx,
        actor,
        {
          fecha,
          horaInicio,
          duracionMinutos: anterior.duracionMinutos,
          servicio: reserva.servicio as Reserva["servicio"],
          clienteId: reserva.clienteId,
        },
        anterior.id,
      )
      const seVuelvenAPisar = anterior.inicioEn < nuevo.finEn && anterior.finEn > nuevo.inicioEn
      await tx.huecoDisponibilidad.update({
        where: { id: nuevo.id },
        data: { estado: "reservado" },
      })
      const cambiada = await tx.reserva.update({
        where: { id },
        data: {
          huecoId: nuevo.id,
          avisos: {
            upsert: {
              where: { reservaId_tipo: { reservaId: id, tipo: "cambiada" } },
              create: { tipo: "cambiada" },
              update: { creadaEn: new Date(), leidaEn: null },
            },
          },
        },
        include: { hueco: true },
      })
      await this.soltar(tx, anterior, !seVuelvenAPisar)
      return publica(cambiada)
    })
  }

  private async bloquearReserva(
    tx: Prisma.TransactionClient,
    actor: IdentidadVerificada,
    id: string,
  ): Promise<FilaReserva> {
    const referencia = await tx.reserva.findFirst({
      where: { id, entrenadorId: actor.sub },
      select: { huecoId: true },
    })
    if (!referencia) throw new NotFoundException("Reserva no encontrada")
    await tx.$queryRaw`SELECT "id" FROM "huecos_disponibilidad" WHERE "id" = ${referencia.huecoId} FOR UPDATE`
    return tx.reserva.findUniqueOrThrow({ where: { id }, include: { hueco: true } })
  }
  async cancelar(actor: IdentidadVerificada, id: string, datos: CancelarReserva): Promise<Reserva> {
    this.entrenador(actor)
    return this.prisma.$transaction(async (tx) => {
      const reserva = await this.bloquearReserva(tx, actor, id)
      if (reserva.estado === "cancelada") {
        if (reserva.devuelto !== datos.devolver)
          throw conflicto(
            "operacion_incompatible",
            "La cancelación ya tiene otra decisión de devolución",
          )
        return publica(reserva)
      }
      // Se devuelve al mismo mes consumido, incluso si el cliente se dio de baja.
      await tx.$queryRaw`SELECT "id" FROM "usuarios" WHERE "id" = ${reserva.clienteId} FOR UPDATE`
      const devolucion = datos.devolver
        ? await tx.movimientoBono.create({
            data: {
              clienteId: reserva.clienteId,
              autorId: actor.sub,
              servicio: reserva.servicio,
              tipo: "devolucion",
              cantidad: reserva.cantidadConsumida,
              mes: reserva.mesCupo,
              nota: "Devolución por cancelación de reserva",
            },
          })
        : null
      const actual = await tx.reserva.update({
        where: { id },
        data: {
          estado: "cancelada",
          canceladaEn: new Date(),
          devuelto: datos.devolver,
          devolucionId: devolucion?.id ?? null,
          avisos: { create: { tipo: "cancelada" } },
        },
        include: { hueco: true },
      })
      await this.soltar(tx, actual.hueco)
      return publica(actual)
    })
  }
  async asistencia(
    actor: IdentidadVerificada,
    id: string,
    datos: MarcarAsistenciaReserva,
  ): Promise<Reserva> {
    this.entrenador(actor)
    return this.prisma.$transaction(async (tx) => {
      const reserva = await this.bloquearReserva(tx, actor, id)
      if (reserva.estado === "cancelada")
        throw conflicto("estado_incompatible", "La reserva está cancelada")
      if (reserva.asistio === datos.asistio) return publica(reserva)
      return publica(
        await tx.reserva.update({
          where: { id },
          data: { asistio: datos.asistio, asistenciaEn: new Date() },
          include: { hueco: true },
        }),
      )
    })
  }
  async agenda(actor: IdentidadVerificada, consulta: ConsultarReservas): Promise<ListadoReservas> {
    this.entrenador(actor)
    return this.listar({ entrenadorId: actor.sub }, consulta)
  }
  async deCliente(
    actor: IdentidadVerificada,
    clienteId: string,
    consulta: ConsultarReservas,
  ): Promise<ListadoReservas> {
    await this.cliente(actor, clienteId)
    return this.listar({ clienteId }, consulta)
  }
  private async listar(
    filtro: Prisma.ReservaWhereInput,
    consulta: ConsultarReservas,
  ): Promise<ListadoReservas> {
    const where = {
      ...filtro,
      hueco: { fecha: { gte: fechaSql(consulta.desde), lte: fechaSql(consulta.hasta) } },
    }
    const [reservas, total] = await this.prisma.$transaction([
      this.prisma.reserva.findMany({
        where,
        include: { hueco: true },
        orderBy: [{ hueco: { inicioEn: "asc" } }, { id: "asc" }],
        take: consulta.limite,
        skip: consulta.desplazamiento,
      }),
      this.prisma.reserva.count({ where }),
    ])
    return { reservas: reservas.map(publica), total }
  }
  async avisos(
    actor: IdentidadVerificada,
    clienteId: string,
    consulta: ConsultarAvisosReserva,
  ): Promise<ListadoAvisosReserva> {
    await this.cliente(actor, clienteId)
    const where = { reserva: { clienteId } }
    const [avisos, total, sinLeer] = await this.prisma.$transaction([
      this.prisma.avisoReserva.findMany({
        where,
        include: { reserva: { include: { hueco: true } } },
        orderBy: [{ creadaEn: "desc" }, { id: "desc" }],
        take: consulta.limite,
        skip: consulta.desplazamiento,
      }),
      this.prisma.avisoReserva.count({ where }),
      this.prisma.avisoReserva.count({ where: { ...where, leidaEn: null } }),
    ])
    return { avisos: avisos.map(avisoPublico), total, sinLeer }
  }
  async leerAviso(actor: IdentidadVerificada, id: string): Promise<AvisoReserva> {
    if (actor.rol !== "cliente") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      const where = { id, reserva: { clienteId: actor.sub } }
      const aviso = await tx.avisoReserva.findFirst({ where, select: { id: true } })
      if (!aviso) throw new NotFoundException("Aviso no encontrado")
      await tx.avisoReserva.updateMany({
        where: { ...where, leidaEn: null },
        data: { leidaEn: new Date() },
      })
      return avisoPublico(
        await tx.avisoReserva.findUniqueOrThrow({
          where: { id },
          include: { reserva: { include: { hueco: true } } },
        }),
      )
    })
  }
}
