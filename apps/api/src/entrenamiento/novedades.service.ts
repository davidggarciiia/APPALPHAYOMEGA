import { Prisma } from "@prisma/client"
import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common"
import {
  ListadoNovedadesSchema,
  type ConsultarNovedades,
  type ListadoNovedades,
  type MarcarNovedadesLeidas,
  type NovedadesLeidas,
  type SesionEntrenador,
} from "@alpha-omega/shared"

import type { IdentidadVerificada } from "../identity/peticion.js"
import { PrismaService } from "../prisma/prisma.service.js"
import { conflicto } from "./documentos.js"
import { registrarNovedad } from "./novedades.js"
import {
  CAMPOS_AVISO,
  DETALLE_AVISO,
  TITULO_Y_AUTOR,
  novedadPublica,
  type FilaNovedad,
} from "./lectura-novedades.js"
import { SesionesService } from "./sesiones.service.js"

type Pagina = { total: number; sinLeer: number } & (FilaNovedad | { id: null })

@Injectable()
export class NovedadesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sesiones: SesionesService,
  ) {}

  async revisar(identidad: IdentidadVerificada, sesionId: string): Promise<SesionEntrenador> {
    if (identidad.rol !== "entrenador") throw new ForbiddenException()
    return this.prisma.$transaction(async (tx) => {
      const fila = await this.sesiones.bloquear(tx, identidad, sesionId)
      if (fila.resultado === null)
        throw conflicto("operacion_incompatible", "Solo se revisan sesiones enviadas")
      if (fila.revisadaEn !== null) return this.sesiones.publica(fila)
      const revisadaEn = new Date()
      const actualizada = await tx.sesionEntrenamiento.update({
        where: { id: sesionId },
        data: { revisadaEn, revisadaPorId: identidad.sub },
        include: { agenda: true },
      })
      await registrarNovedad(tx, {
        sesionId,
        clienteId: fila.clienteId,
        autorId: identidad.sub,
        audiencia: "cliente",
        tipo: "sesion_revisada",
      })
      return this.sesiones.publica(actualizada)
    })
  }

  async listar(
    identidad: IdentidadVerificada,
    clienteId: string,
    consulta: ConsultarNovedades,
  ): Promise<ListadoNovedades> {
    this.sesiones.comprobarAcceso(identidad, clienteId)
    // El contador y la página proceden de una sola instantánea, también si se
    // pide un desplazamiento posterior al último aviso o el cliente no tiene avisos.
    const filas = await this.prisma.$queryRaw<Pagina[]>(Prisma.sql`
      WITH visibles AS MATERIALIZED (
        SELECT ${CAMPOS_AVISO}
        FROM novedades_entrenamiento n
        LEFT JOIN lecturas_novedades l ON l."novedadId" = n.id AND l."usuarioId" = ${identidad.sub}
        WHERE n."clienteId" = ${clienteId} AND n.audiencia = ${identidad.rol}
          AND n.tipo <> 'sesion_revisada'
      )
      SELECT t.total, t."sinLeer", ${DETALLE_AVISO}
      FROM usuarios c
      CROSS JOIN (
        SELECT COUNT(*)::int AS total,
          (COUNT(*) FILTER (WHERE "leidaEn" IS NULL))::int AS "sinLeer" FROM visibles
      ) t
      LEFT JOIN (
        SELECT * FROM visibles ORDER BY "creadaEn" DESC, id ASC
        LIMIT ${consulta.limite} OFFSET ${consulta.desplazamiento}
      ) v ON TRUE
      ${TITULO_Y_AUTOR}
      WHERE c.id = ${clienteId} AND c.rol = 'cliente'
      ORDER BY v."creadaEn" DESC, v.id ASC
    `)
    const primera = filas[0]
    if (!primera) throw new NotFoundException("Cliente no disponible")
    return ListadoNovedadesSchema.parse({
      total: primera.total,
      sinLeer: primera.sinLeer,
      novedades: filas.flatMap((fila) => (fila.id === null ? [] : [novedadPublica(fila)])),
    })
  }

  async marcarLeidas(
    identidad: IdentidadVerificada,
    sesionId: string,
    datos: MarcarNovedadesLeidas,
  ): Promise<NovedadesLeidas> {
    const sesion = await this.prisma.sesionEntrenamiento.findUnique({
      where: { id: sesionId, ...(identidad.rol === "cliente" ? { clienteId: identidad.sub } : {}) },
      select: {
        clienteId: true,
        novedades: {
          where: { id: { in: datos.novedadIds }, audiencia: identidad.rol },
          select: { id: true },
        },
      },
    })
    if (!sesion) throw new NotFoundException("Entrenamiento no disponible")
    this.sesiones.comprobarAcceso(identidad, sesion.clienteId)
    if (sesion.novedades.length !== datos.novedadIds.length)
      throw new NotFoundException("Novedad no disponible")
    await this.prisma.lecturaNovedad.createMany({
      data: datos.novedadIds.map((novedadId) => ({ novedadId, usuarioId: identidad.sub })),
      skipDuplicates: true,
    })
    return { leidas: datos.novedadIds.length }
  }
}
