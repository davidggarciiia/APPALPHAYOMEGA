import { ForbiddenException, Injectable } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import {
  AVISOS_SEGUIMIENTO_POR_BUZON,
  CLIENTES_POR_PAGINA_AVISOS,
  NOVEDADES_POR_BUZON,
  ContadorNotificacionesSchema,
  PaginaNotificacionesEntrenadorSchema,
  type ConsultaNotificacionesEntrenador,
  type ContadorNotificaciones,
  type PaginaNotificacionesEntrenador,
} from "@alpha-omega/shared"
import { nombreDeAutor } from "../entrenamiento/nombre-autor.js"
import { novedadPublica, relacionesNovedad } from "../entrenamiento/novedades.service.js"
import { avisoFotosRecibidas } from "../seguimiento/valoraciones-novedades.service.js"
import type { IdentidadVerificada } from "../identity/peticion.js"
import { PrismaService } from "../prisma/prisma.service.js"

type Cliente = { id: string; nombre: string; apellidos: string | null }
type Novedad = { clienteId: string; id: string; total: number; sinLeer: number }
type Foto = {
  clienteId: string
  id: string
  estado: string
  recibidaEn: Date
  leidoEn: Date | null
}

const EN_CARTERA = Prisma.sql`c.rol = 'cliente' AND c.estado IN ('activo','pendiente')`
const ENTRENAMIENTO = Prisma.sql`
  n."clienteId" = c.id AND n.audiencia = 'entrenador' AND n.tipo <> 'sesion_revisada'`
const RECIBIDA = Prisma.sql`s."clienteId" = c.id AND s."recibidaEn" IS NOT NULL`

// Se limita ANTES de comprobar vigencia y lectura, igual que en /seguimiento.
const FOTOS = Prisma.sql`LATERAL (
  SELECT s.id, s.estado, s."recibidaEn" FROM solicitudes_fotos s WHERE ${RECIBIDA}
  ORDER BY s."recibidaEn" DESC, s.id DESC LIMIT ${AVISOS_SEGUIMIENTO_POR_BUZON}
) f`

@Injectable()
export class NotificacionesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Una consulta al entrar. No se cargan la cartera ni los documentos. */
  async contador(actor: IdentidadVerificada): Promise<ContadorNotificaciones> {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
    const [contador] = await this.prisma.$queryRaw<ContadorNotificaciones[]>(Prisma.sql`
      SELECT (
        (SELECT COUNT(*) FROM usuarios c JOIN novedades_entrenamiento n ON ${ENTRENAMIENTO}
          WHERE ${EN_CARTERA} AND NOT EXISTS (
            SELECT 1 FROM lecturas_novedades l WHERE l."novedadId" = n.id AND l."usuarioId" = ${actor.sub}
          )) +
        (SELECT COUNT(*) FROM usuarios c CROSS JOIN ${FOTOS}
          WHERE ${EN_CARTERA} AND f.estado = 'recibida' AND NOT EXISTS (
            SELECT 1 FROM lecturas_avisos_seguimiento l WHERE l."avisoId" = f.id AND l."usuarioId" = ${actor.sub}
          ))
      )::int AS "sinLeer"
    `)
    return ContadorNotificacionesSchema.parse(contador)
  }

  async pagina(
    actor: IdentidadVerificada,
    { despues }: ConsultaNotificacionesEntrenador,
  ): Promise<PaginaNotificacionesEntrenador> {
    if (actor.rol !== "entrenador") throw new ForbiddenException()
    // La cartera, los totales y las lecturas pertenecen a la misma instantánea.
    return this.prisma.$transaction(
      async (tx) => {
        const filas = await tx.$queryRaw<Cliente[]>(Prisma.sql`
        SELECT c.id, c.nombre, c.apellidos FROM usuarios c
        WHERE ${EN_CARTERA} ${despues ? Prisma.sql`AND c.id > ${despues}` : Prisma.empty}
          AND (EXISTS (SELECT 1 FROM novedades_entrenamiento n WHERE ${ENTRENAMIENTO})
            OR EXISTS (SELECT 1 FROM solicitudes_fotos s WHERE ${RECIBIDA}))
        ORDER BY c.id LIMIT ${CLIENTES_POR_PAGINA_AVISOS + 1}
      `)
        if (!filas.length) return { clientes: [], siguiente: null }
        const clientes = filas.slice(0, CLIENTES_POR_PAGINA_AVISOS)
        const ids = clientes.map((c) => c.id)
        // Los contadores se calculan sobre el historial completo antes del límite
        // por cliente. Solo se hidratan las novedades que viajan a la pantalla.
        const novedades = await tx.$queryRaw<Novedad[]>(Prisma.sql`
        SELECT c.id AS "clienteId", v.id, v.total, v."sinLeer"
        FROM usuarios c CROSS JOIN LATERAL (
          SELECT n.id, n."creadaEn", (COUNT(*) OVER ())::int AS total,
            (COUNT(*) FILTER (WHERE l."leidaEn" IS NULL) OVER ())::int AS "sinLeer"
          FROM novedades_entrenamiento n
          LEFT JOIN lecturas_novedades l ON l."novedadId" = n.id AND l."usuarioId" = ${actor.sub}
          WHERE ${ENTRENAMIENTO}
          ORDER BY n."creadaEn" DESC, n.id ASC LIMIT ${NOVEDADES_POR_BUZON}
        ) v WHERE c.id IN (${Prisma.join(ids)})
        ORDER BY c.id, v."creadaEn" DESC, v.id ASC
      `)
        const fotos = await tx.$queryRaw<Foto[]>(Prisma.sql`
        SELECT c.id AS "clienteId", f.id, f.estado::text AS estado, f."recibidaEn", l."leidoEn"
        FROM usuarios c CROSS JOIN ${FOTOS}
        LEFT JOIN lecturas_avisos_seguimiento l ON l."avisoId" = f.id AND l."usuarioId" = ${actor.sub}
        WHERE c.id IN (${Prisma.join(ids)})
        ORDER BY c.id, f."recibidaEn" DESC, f.id DESC
      `)
        const detalles = await tx.novedadEntrenamiento.findMany({
          where: {
            id: { in: novedades.map((n) => n.id) },
            clienteId: { in: ids },
            audiencia: "entrenador",
          },
          include: relacionesNovedad(actor.sub),
        })
        const porId = new Map(detalles.map((n) => [n.id, novedadPublica(n)]))
        return PaginaNotificacionesEntrenadorSchema.parse({
          siguiente: filas.length > clientes.length ? ids[ids.length - 1] : null,
          clientes: clientes.map((cliente) => {
            const lista = novedades.filter((n) => n.clienteId === cliente.id)
            const avisos = fotos
              .filter((f) => f.clienteId === cliente.id)
              .map((f) => ({
                ...avisoFotosRecibidas(cliente, f.id, f.estado, f.recibidaEn),
                leidoEn: f.leidoEn?.toISOString() ?? null,
              }))
            return {
              id: cliente.id,
              nombre: nombreDeAutor(cliente),
              entrenamiento: {
                novedades: lista.map((n) => porId.get(n.id)),
                total: lista[0]?.total ?? 0,
                sinLeer: lista[0]?.sinLeer ?? 0,
              },
              seguimiento: {
                avisos,
                sinLeer: avisos.filter((a) => a.vigente && !a.leidoEn).length,
              },
            }
          }),
        })
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    )
  }
}
