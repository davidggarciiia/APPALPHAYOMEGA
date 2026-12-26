import { Injectable, NotFoundException } from "@nestjs/common"
import {
  BandejaFotosSchema,
  MAX_DIRECTAS_POR_REVISION,
  ListadoSolicitudesFotosSchema,
  type RevisionFotoDirecta,
  SolicitudFotosSchema,
  vistasPendientes,
  type BandejaFotos,
  type CrearSolicitudFotos,
  type ListadoSolicitudesFotos,
  type SolicitudFotos,
} from "@alpha-omega/shared"
import type { Prisma } from "@prisma/client"

import { fechaSql } from "../agenda/fechas.js"
import { conflicto, esCodigoPrisma } from "../entrenamiento/documentos.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { medioPublico } from "../medios/medios.service.js"
import { PrismaService } from "../prisma/prisma.service.js"

const APORTADA = { progresoDirecto: true, origen: "cliente", estado: "disponible" } as const
const SIN_REVISAR = { ...APORTADA, revisadaDirectaEn: null } as const
const AUTOR = { select: { id: true, nombre: true, apellidos: true } } as const
const INCLUIR = {
  autor: AUTOR,
  medios: {
    where: { estado: { not: "pendiente" } },
    include: { autor: AUTOR },
    orderBy: [{ creadoEn: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.SolicitudFotosInclude

type Fila = Prisma.SolicitudFotosGetPayload<{ include: typeof INCLUIR }>

function solicitud(fila: Fila): SolicitudFotos {
  return SolicitudFotosSchema.parse({
    id: fila.id,
    clienteId: fila.clienteId,
    autor: {
      id: fila.autor.id,
      nombre: [fila.autor.nombre, fila.autor.apellidos].filter(Boolean).join(" "),
    },
    vistas: fila.vistas,
    fechaLimite: fila.fechaLimite?.toISOString().slice(0, 10) ?? null,
    mensaje: fila.mensaje,
    estado: fila.estado,
    creadaEn: fila.creadaEn.toISOString(),
    recibidaEn: fila.recibidaEn?.toISOString() ?? null,
    revisadaEn: fila.revisadaEn?.toISOString() ?? null,
    medios: fila.medios.map(medioPublico),
  })
}

/**
 * Fotos que el entrenador pide al cliente. El cliente las aporta con el flujo
 * de medios; que lleguen las marca «recibidas», y solo una acción explícita del
 * entrenador las marca «revisadas».
 */
@Injectable()
export class SolicitudesFotosService {
  constructor(private readonly prisma: PrismaService) {}

  private async clienteActivo(clienteId: string): Promise<void> {
    const cliente = await this.prisma.usuario.findFirst({
      where: { id: clienteId, rol: "cliente" },
      select: { estado: true },
    })
    if (!cliente) throw new NotFoundException("Cliente no disponible")
    if (cliente.estado === "desactivado")
      throw conflicto("operacion_incompatible", "Este cliente está dado de baja")
  }

  async crear(
    actor: IdentidadVerificada,
    clienteId: string,
    datos: CrearSolicitudFotos,
  ): Promise<SolicitudFotos> {
    await this.clienteActivo(clienteId)
    const repetida = async (): Promise<SolicitudFotos | null> => {
      const previa = await this.prisma.solicitudFotos.findUnique({
        where: { autorId_operacionId: { autorId: actor.sub, operacionId: datos.operacionId } },
        include: INCLUIR,
      })
      if (!previa) return null
      const igual =
        previa.clienteId === clienteId &&
        previa.vistas.join(",") === datos.vistas.join(",") &&
        (previa.fechaLimite?.toISOString().slice(0, 10) ?? null) === datos.fechaLimite &&
        previa.mensaje === datos.mensaje
      if (!igual)
        throw conflicto("operacion_incompatible", "Esta operación ya se utilizó con otro contenido")
      return solicitud(previa)
    }
    const antes = await repetida()
    if (antes) return antes
    try {
      return solicitud(
        await this.prisma.solicitudFotos.create({
          data: {
            clienteId,
            autorId: actor.sub,
            operacionId: datos.operacionId,
            vistas: datos.vistas,
            fechaLimite: datos.fechaLimite ? fechaSql(datos.fechaLimite) : null,
            mensaje: datos.mensaje,
          },
          include: INCLUIR,
        }),
      )
    } catch (error) {
      if (esCodigoPrisma(error, "P2002")) {
        const ganadora = await repetida()
        if (ganadora) return ganadora
      }
      throw error
    }
  }

  /** Consultas por lotes. La bandeja no lee ni firma objetos, notas o datos de contacto. */
  async bandeja(): Promise<BandejaFotos> {
    const activos = { estado: "activo", rol: "cliente" } as const
    const [clientes, ultimas] = await Promise.all([
      this.prisma.usuario.findMany({
        where: activos,
        orderBy: [{ nombre: "asc" }, { apellidos: "asc" }, { id: "asc" }],
        select: {
          id: true,
          nombre: true,
          apellidos: true,
          _count: { select: { fotos: { where: SIN_REVISAR } } },
          solicitudesFotos: {
            where: { estado: { not: "revisada" } },
            select: {
              vistas: true,
              fechaLimite: true,
              medios: {
                where: { estado: "disponible" },
                select: { vista: true, estado: true },
              },
            },
          },
        },
      }),
      this.prisma.medioFoto.groupBy({
        by: ["clienteId"],
        where: { estado: "disponible", cliente: activos },
        _max: { fechaToma: true },
      }),
    ])
    const toma = new Map(ultimas.map((f) => [f.clienteId, f._max.fechaToma]))
    return BandejaFotosSchema.parse({
      clientes: clientes.map(({ id, nombre, apellidos, solicitudesFotos, _count }) => {
        let recibidas = 0
        let pendientes = 0
        let limite: Date | null = null
        for (const { vistas, medios, fechaLimite } of solicitudesFotos) {
          const faltan = vistasPendientes(vistas, medios).length
          recibidas += vistas.length - faltan
          pendientes += faltan
          if (faltan && fechaLimite && (!limite || fechaLimite < limite)) limite = fechaLimite
        }
        return {
          clienteId: id,
          nombre,
          apellidos,
          recibidas,
          ...(_count.fotos > 0 && { directas: _count.fotos }),
          pendientes,
          fechaLimite: limite?.toISOString().slice(0, 10) ?? null,
          ultimaToma: toma.get(id)?.toISOString().slice(0, 10) ?? null,
        }
      }),
    })
  }

  async listar(clienteId: string, conDirectas = false): Promise<ListadoSolicitudesFotos> {
    const [solicitudes, directas] = await Promise.all([
      this.solicitudesDe(clienteId),
      conDirectas ? this.fotosSinRevisar(clienteId) : undefined,
    ])
    return ListadoSolicitudesFotosSchema.parse({ solicitudes, ...(directas && { directas }) })
  }

  private async fotosSinRevisar(clienteId: string): Promise<ListadoSolicitudesFotos["directas"]> {
    const fotos = await this.prisma.medioFoto.findMany({
      where: { ...SIN_REVISAR, clienteId, cliente: { rol: "cliente", estado: "activo" } },
      select: { id: true, vista: true, fechaToma: true, etiqueta: true },
      orderBy: [{ confirmadoEn: "asc" }, { id: "asc" }],
      take: MAX_DIRECTAS_POR_REVISION + 1,
    })
    return {
      clienteId,
      fotos: fotos
        .slice(0, MAX_DIRECTAS_POR_REVISION)
        .map((f) => ({ ...f, fechaToma: f.fechaToma.toISOString().slice(0, 10) })),
      hayMas: fotos.length > MAX_DIRECTAS_POR_REVISION,
    }
  }

  /** Un doble toque o dos entrenadores solo registran una vez la revisión de esta foto.
   * Las demás fotos del cliente y sus solicitudes quedan intactas. */
  async revisarDirecta(clienteId: string, medioId: string): Promise<RevisionFotoDirecta> {
    const destino = {
      id: medioId,
      clienteId,
      ...APORTADA,
      cliente: { rol: "cliente", estado: "activo" },
    } as const
    const cambio = await this.prisma.medioFoto.updateMany({
      where: { ...destino, revisadaDirectaEn: null },
      data: { revisadaDirectaEn: new Date() },
    })
    if (!cambio.count) {
      const revisada = await this.prisma.medioFoto.findFirst({
        where: { ...destino, revisadaDirectaEn: { not: null } },
        select: { id: true },
      })
      if (!revisada) throw new NotFoundException("Foto no disponible")
    }
    return { medioId }
  }

  private async solicitudesDe(clienteId: string): Promise<SolicitudFotos[]> {
    // El límite del historial nunca debe esconder una petición todavía abierta.
    const revisadas = await this.prisma.solicitudFotos.findMany({
      where: { clienteId, estado: "revisada" },
      select: { id: true },
      orderBy: [{ creadaEn: "desc" }, { id: "desc" }],
      take: 50,
    })
    const filas = await this.prisma.solicitudFotos.findMany({
      where: {
        clienteId,
        OR: [{ estado: { not: "revisada" } }, { id: { in: revisadas.map(({ id }) => id) } }],
      },
      include: INCLUIR,
      orderBy: [{ creadaEn: "desc" }, { id: "desc" }],
    })
    return filas.map(solicitud)
  }

  /** «Revisada» solo por acción explícita, y solo si hay algo recibido. */
  async revisar(clienteId: string, id: string, operacionId: string): Promise<SolicitudFotos> {
    return this.prisma.$transaction(async (tx) => {
      // Mismo candado que la confirmación, antes de leer fotos o decidir estado.
      await tx.solicitudFotos.updateMany({ where: { id, clienteId }, data: { clienteId } })
      const fila = await tx.solicitudFotos.findFirst({ where: { id, clienteId }, include: INCLUIR })
      if (!fila) throw new NotFoundException("Solicitud no disponible")
      if (fila.revisionOperacionId === operacionId) return solicitud(fila)
      if (fila.estado === "revisada")
        throw conflicto("estado_incompatible", "Esta solicitud ya está revisada")
      if (fila.estado !== "recibida")
        throw conflicto("estado_incompatible", "Aún no ha llegado ninguna foto de esta solicitud")
      await tx.solicitudFotos.updateMany({
        where: { id, estado: "recibida" },
        data: { estado: "revisada", revisadaEn: new Date(), revisionOperacionId: operacionId },
      })
      return solicitud(
        await tx.solicitudFotos.findUniqueOrThrow({ where: { id }, include: INCLUIR }),
      )
    })
  }
}
