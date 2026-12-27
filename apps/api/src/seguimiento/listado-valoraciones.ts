import { Prisma } from "@prisma/client"
import {
  ListadoValoracionesPublicadasSchema,
  ListadoValoracionesSchema,
  type ConsultarValoraciones,
  type ListadoValoraciones,
  type ListadoValoracionesPublicadas,
  type TipoValoracion,
} from "@alpha-omega/shared"
import type { IdentidadVerificada } from "../identity/peticion.js"
import type { PrismaService } from "../prisma/prisma.service.js"

type Visita = {
  total: number
  id: string | null
  tipo: TipoValoracion | null
  creadaEn: Date | null
  fechaBorrador: Date | null
  fechaPublica: Date | null
  publicadaEn: Date | null
  numero: number | null
}

/**
 * Una lectura coherente del total y la página. Solo se piden fechas, estados e
 * identificadores. Ni siquiera se consulta un borrador para la vista pública.
 * La fila del total se conserva aunque el desplazamiento exceda la última visita.
 */
export async function listarValoraciones(
  prisma: PrismaService,
  actor: IdentidadVerificada,
  clienteId: string,
  consulta: ConsultarValoraciones,
): Promise<ListadoValoraciones | ListadoValoracionesPublicadas> {
  const privada = actor.rol === "entrenador"
  const visibles = privada
    ? Prisma.empty
    : Prisma.sql`AND EXISTS (
        SELECT 1 FROM "publicaciones_valoracion" p WHERE p."valoracionId" = v.id
      )`
  const borrador = privada
    ? Prisma.sql`LEFT JOIN "borradores_valoracion" b
        ON b."valoracionAbiertaId" = v.id AND b."valoracionId" = v.id`
    : Prisma.empty
  const filas = await prisma.$queryRaw<Visita[]>`
    WITH visitas AS (
      SELECT v.id, v.tipo, v."creadaEn"
      FROM "valoraciones" v
      WHERE v."clienteId" = ${clienteId} ${visibles}
    ), pagina AS (
      SELECT * FROM visitas
      ORDER BY "creadaEn" DESC, id DESC
      LIMIT ${consulta.limite} OFFSET ${consulta.desplazamiento}
    )
    SELECT t.total, v.id, v.tipo::text AS tipo, v."creadaEn",
      ${privada ? Prisma.sql`b."fechaToma"` : Prisma.sql`NULL::date`} AS "fechaBorrador",
      p."fechaToma" AS "fechaPublica", p."publicadaEn", p.numero
    FROM (SELECT count(*)::int AS total FROM visitas) t
    LEFT JOIN pagina v ON true
    LEFT JOIN LATERAL (
      SELECT "fechaToma", "publicadaEn", numero FROM "publicaciones_valoracion"
      WHERE "valoracionId" = v.id ORDER BY numero DESC LIMIT 1
    ) p ON true
    ${borrador}
    ORDER BY v."creadaEn" DESC, v.id DESC
  `
  const total = filas[0]?.total ?? 0
  const valoraciones = filas
    .filter((v) => v.id !== null)
    .map((v) => {
      const fecha = privada ? (v.fechaBorrador ?? v.fechaPublica ?? v.creadaEn) : v.fechaPublica
      return {
        id: v.id,
        tipo: v.tipo,
        fechaToma: fecha?.toISOString().slice(0, 10),
        publicadaEn: v.publicadaEn?.toISOString() ?? null,
        numeroPublicacion: v.numero,
        ...(privada && {
          estado: v.numero === null ? "borrador" : v.fechaBorrador ? "corrigiendo" : "publicada",
        }),
      }
    })
  const schema = privada ? ListadoValoracionesSchema : ListadoValoracionesPublicadasSchema
  return schema.parse({ total, valoraciones })
}
