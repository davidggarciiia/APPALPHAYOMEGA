import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import type { Prisma, SolicitudEntreno as FilaSolicitud } from "@prisma/client"
import {
  DIAS_PARA_PEDIR_ENTRENO,
  ListadoSolicitudesEntrenoSchema,
  MisBonosSchema,
  ServicioConBonoSchema,
  SolicitudEntrenoSchema,
  type AceptarSolicitudEntreno,
  type ListadoSolicitudesEntreno,
  type MisBonos,
  type PedirEntreno,
  type RechazarSolicitudEntreno,
  type Reserva,
  type SolicitudEntreno,
} from "@alpha-omega/shared"
import { fechaSql, hoyEnMadrid, sumarDias } from "../agenda/fechas.js"
import { BonosService } from "../bonos/bonos.service.js"
import { SERVICIO_EN_FRASE } from "../bonos/nombres.js"
import { conflicto, invalida } from "../entrenamiento/documentos.js"
import { nombreDeAutor } from "../entrenamiento/nombre-autor.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { PrismaService } from "../prisma/prisma.service.js"
import { ReservasService } from "./reservas.service.js"

function publica(fila: FilaSolicitud): SolicitudEntreno {
  return SolicitudEntrenoSchema.parse({
    id: fila.id,
    clienteId: fila.clienteId,
    servicio: fila.servicio,
    fecha: fila.fecha.toISOString().slice(0, 10),
    franja: fila.franja,
    nota: fila.nota,
    estado: fila.estado,
    respuesta: fila.respuesta,
    reservaId: fila.reservaId,
    creadaEn: fila.creadaEn.toISOString(),
    resueltaEn: fila.resueltaEn?.toISOString() ?? null,
  })
}

/**
 * El cliente pide y el entrenador decide. Una solicitud no aparta hueco ni gasta saldo: la cita y
 * su crédito nacen juntos al aceptarla, con las mismas reglas que una cita asignada a mano.
 */
@Injectable()
export class SolicitudesEntrenoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bonos: BonosService,
    private readonly reservas: ReservasService,
  ) {}

  async mias(actor: IdentidadVerificada): Promise<MisBonos> {
    if (actor.rol !== "cliente") throw new ForbiddenException()
    const clienteId = actor.sub
    const hoy = hoyEnMadrid()
    const primero = hoy.slice(0, 8) + "01"
    const siguiente = sumarDias(primero, 31).slice(0, 8) + "01"
    const [saldos, usados, solicitudes] = await this.prisma.$transaction([
      this.prisma.movimientoBono.groupBy({
        by: ["servicio"],
        where: { clienteId },
        orderBy: { servicio: "asc" },
        _sum: { cantidad: true },
      }),
      // Una cita cancelada sin devolución también se ha gastado.
      this.prisma.reserva.findMany({
        where: {
          clienteId,
          devuelto: false,
          hueco: { fecha: { gte: fechaSql(primero), lt: fechaSql(siguiente) } },
        },
        select: { servicio: true },
      }),
      this.prisma.solicitudEntreno.findMany({
        where: { clienteId },
        orderBy: [{ creadaEn: "desc" }, { id: "desc" }],
        take: 20,
      }),
    ])
    return MisBonosSchema.parse({
      bonos: ServicioConBonoSchema.options.map((servicio) => ({
        servicio,
        disponibles: saldos.find((s) => s.servicio === servicio)?._sum?.cantidad ?? 0,
        esteMes: usados.filter((u) => u.servicio === servicio).length,
      })),
      solicitudes: solicitudes.map(publica),
    })
  }

  async pedir(actor: IdentidadVerificada, datos: PedirEntreno): Promise<SolicitudEntreno> {
    if (actor.rol !== "cliente") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      // El candado del cliente ordena sus peticiones con cualquier cambio de su saldo.
      const disponibles = await this.bonos.prepararSolicitud(tx, actor, datos.servicio)
      const anterior = await tx.solicitudEntreno.findUnique({
        where: {
          clienteId_operacionId: { clienteId: actor.sub, operacionId: datos.operacionId },
        },
      })
      if (anterior) {
        const previa = publica(anterior)
        if (
          previa.servicio !== datos.servicio ||
          previa.fecha !== datos.fecha ||
          previa.franja !== datos.franja ||
          previa.nota !== datos.nota
        )
          throw conflicto("operacion_incompatible", "Esta operación ya se usó para otra solicitud")
        return previa
      }
      const hoy = hoyEnMadrid()
      if (datos.fecha < hoy) throw invalida("Ese día ya ha pasado. Elige otro.")
      if (datos.fecha > sumarDias(hoy, DIAS_PARA_PEDIR_ENTRENO))
        throw invalida(`Solo se puede pedir con ${DIAS_PARA_PEDIR_ENTRENO} días de antelación.`)
      const { varios } = SERVICIO_EN_FRASE[datos.servicio]
      if (disponibles < 1) throw conflicto("estado_incompatible", `No te quedan ${varios}`)
      const pendientes = await tx.solicitudEntreno.count({
        where: { clienteId: actor.sub, servicio: datos.servicio, estado: "pendiente" },
      })
      if (pendientes >= disponibles)
        throw conflicto(
          "estado_incompatible",
          `Ya has pedido todos los ${varios} que te quedan. Espera la respuesta de tu entrenador.`,
        )
      return publica(
        await tx.solicitudEntreno.create({
          data: { ...datos, fecha: fechaSql(datos.fecha), clienteId: actor.sub },
        }),
      )
    })
  }

  async retirar(actor: IdentidadVerificada, id: string): Promise<SolicitudEntreno> {
    if (actor.rol !== "cliente") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      const solicitud = await this.bloquear(tx, id, { clienteId: actor.sub })
      if (solicitud.estado === "retirada") return publica(solicitud)
      if (solicitud.estado !== "pendiente")
        throw conflicto("estado_incompatible", "Tu entrenador ya ha respondido a esta solicitud")
      return publica(
        await tx.solicitudEntreno.update({
          where: { id },
          data: { estado: "retirada", resueltaEn: new Date() },
        }),
      )
    })
  }

  /** Solo las que esperan respuesta, con lo necesario para decidir y escribir a la persona. */
  async pendientes(actor: IdentidadVerificada): Promise<ListadoSolicitudesEntreno> {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
    const where = { estado: "pendiente", cliente: { estado: { not: "desactivado" } } } as const
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.solicitudEntreno.findMany({
        where,
        include: { cliente: { select: { nombre: true, apellidos: true, telefono: true } } },
        orderBy: [{ creadaEn: "asc" }, { id: "asc" }],
        take: 100,
      }),
      this.prisma.solicitudEntreno.count({ where }),
    ])
    const saldos = await this.prisma.movimientoBono.groupBy({
      by: ["clienteId", "servicio"],
      where: {
        clienteId: { in: [...new Set(filas.map((f) => f.clienteId))] },
      },
      _sum: { cantidad: true },
    })
    const disponibles = (fila: FilaSolicitud): number =>
      saldos.find((s) => s.clienteId === fila.clienteId && s.servicio === fila.servicio)?._sum
        .cantidad ?? 0
    return ListadoSolicitudesEntrenoSchema.parse({
      total,
      solicitudes: filas.map((fila) => ({
        ...publica(fila),
        nombre: nombreDeAutor(fila.cliente),
        telefono: fila.cliente.telefono,
        disponibles: disponibles(fila),
      })),
    })
  }

  /** Crea la cita, gasta el crédito y responde a la solicitud, o no hace nada. */
  async aceptar(
    actor: IdentidadVerificada,
    id: string,
    datos: AceptarSolicitudEntreno,
  ): Promise<Reserva> {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      const solicitud = await this.bloquear(tx, id)
      if (solicitud.reservaId !== null) {
        const cita = await this.reservas.leer(tx, solicitud.reservaId)
        if (
          cita.fecha !== datos.fecha ||
          cita.horaInicio !== datos.horaInicio ||
          cita.duracionMinutos !== datos.duracionMinutos
        )
          throw conflicto("operacion_incompatible", "Esta solicitud ya se aceptó con otra hora")
        return cita
      }
      this.exigirPendiente(solicitud)
      const cita = await this.reservas.crearEn(tx, actor, datos, {
        operacionId: solicitud.id,
        clienteId: solicitud.clienteId,
        servicio: ServicioConBonoSchema.parse(solicitud.servicio),
      })
      await tx.solicitudEntreno.update({
        where: { id },
        data: {
          estado: "aceptada",
          resueltaEn: new Date(),
          resueltaPorId: actor.sub,
          reservaId: cita.id,
        },
      })
      return cita
    })
  }

  async rechazar(
    actor: IdentidadVerificada,
    id: string,
    { respuesta }: RechazarSolicitudEntreno,
  ): Promise<SolicitudEntreno> {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      const solicitud = await this.bloquear(tx, id)
      if (solicitud.estado === "rechazada" && solicitud.respuesta === respuesta)
        return publica(solicitud)
      this.exigirPendiente(solicitud)
      return publica(
        await tx.solicitudEntreno.update({
          where: { id },
          data: {
            estado: "rechazada",
            respuesta,
            resueltaEn: new Date(),
            resueltaPorId: actor.sub,
          },
        }),
      )
    })
  }

  private exigirPendiente({ estado }: FilaSolicitud): void {
    if (estado === "pendiente") return
    throw conflicto(
      "estado_incompatible",
      estado === "retirada"
        ? "El cliente ha retirado esta solicitud"
        : "Esta solicitud ya tiene respuesta",
    )
  }

  private async bloquear(
    tx: Prisma.TransactionClient,
    id: string,
    alcance: { clienteId?: string } = {},
  ): Promise<FilaSolicitud> {
    await tx.$queryRaw`SELECT "id" FROM "solicitudes_entreno" WHERE "id" = ${id} FOR UPDATE`
    const solicitud = await tx.solicitudEntreno.findFirst({ where: { id, ...alcance } })
    if (!solicitud) throw new NotFoundException("Solicitud no encontrada")
    return solicitud
  }
}
