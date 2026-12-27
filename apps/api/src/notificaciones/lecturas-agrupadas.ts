import { ConflictException, ForbiddenException } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import {
  NovedadesLeidasSchema,
  type MarcarBandeja,
  type NovedadesLeidas,
} from "@alpha-omega/shared"
import type { IdentidadVerificada } from "../identity/peticion.js"
import type { PrismaService } from "../prisma/prisma.service.js"
import { EN_CARTERA, ENTRENAMIENTO, FOTOS } from "./alcance-avisos.js"

/**
 * Una única instantánea para comprobar las cabeceras e insertar las lecturas.
 * Si cambia alguna entre la consulta y el toque se rechaza el lote entero.
 * Repetir una confirmación o hacerla desde dos dispositivos conserva la primera
 * fecha de lectura. Solo se insertan lecturas del propio entrenador.
 */
export async function leerBandeja(
  prisma: PrismaService,
  actor: IdentidadVerificada,
  datos: MarcarBandeja,
): Promise<NovedadesLeidas> {
  if (actor.rol !== "entrenador") throw new ForbiddenException()
  const peticiones = datos.clientes.map(({ id, entrenamiento, fotos }) => ({
    id,
    sesion: entrenamiento?.ultimaId,
    entrenos: entrenamiento?.total,
    foto: fotos?.ultimaId,
    entregas: fotos?.total,
  }))
  const [confirmacion] = await prisma.$queryRaw<{ valida: boolean; leidas: number }[]>(Prisma.sql`
 WITH solicitados AS MATERIALIZED (
   SELECT p.* FROM jsonb_to_recordset(${JSON.stringify(peticiones)}::jsonb)
     AS p(id text, sesion text, entrenos int, foto text, entregas int)
   JOIN usuarios c ON c.id=p.id WHERE ${EN_CARTERA}
 ), entrenamientos AS MATERIALIZED (
   SELECT c.id AS persona,n.id,
     ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY n."creadaEn" DESC,n.id ASC) AS posicion
   FROM solicitados c JOIN novedades_entrenamiento n ON ${ENTRENAMIENTO}
   WHERE c.sesion IS NOT NULL
 ), fotos AS MATERIALIZED (
   SELECT c.id AS persona,f.id,f.estado,
     ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY f."recibidaEn" DESC,f.id DESC) AS posicion
   FROM solicitados c CROSS JOIN ${FOTOS}
   WHERE c.foto IS NOT NULL
 ), comprobacion AS (
   SELECT COUNT(*)=${peticiones.length} AS valida
   FROM solicitados p
   LEFT JOIN (
     SELECT persona, COUNT(*) AS total, MAX(id) FILTER (WHERE posicion=1) AS primera
     FROM entrenamientos GROUP BY persona
   ) n ON n.persona=p.id
   LEFT JOIN (
     SELECT persona, COUNT(*) AS total, MAX(id) FILTER (WHERE posicion=1) AS primera
     FROM fotos GROUP BY persona
   ) f ON f.persona=p.id
   WHERE (p.sesion IS NULL OR (n.total=p.entrenos AND n.primera=p.sesion))
     AND (p.foto IS NULL OR (f.total=p.entregas AND f.primera=p.foto))
 ), sesiones_leidas AS (
   INSERT INTO lecturas_novedades ("usuarioId","novedadId")
   SELECT ${actor.sub},n.id FROM entrenamientos n
   WHERE (SELECT valida FROM comprobacion) AND NOT EXISTS (
     SELECT 1 FROM lecturas_novedades l WHERE l."usuarioId"=${actor.sub} AND l."novedadId"=n.id
   )
   ORDER BY n.id ON CONFLICT DO NOTHING RETURNING 1
 ), fotos_leidas AS (
   INSERT INTO lecturas_avisos_seguimiento ("usuarioId","avisoId",tipo)
   SELECT ${actor.sub},f.id,'fotosRecibidas' FROM fotos f
   WHERE f.estado='recibida' AND (SELECT valida FROM comprobacion) AND NOT EXISTS (
     SELECT 1 FROM lecturas_avisos_seguimiento l WHERE l."usuarioId"=${actor.sub} AND l."avisoId"=f.id
   )
   ORDER BY f.id ON CONFLICT DO NOTHING RETURNING 1
 )
 SELECT valida, ((SELECT COUNT(*) FROM sesiones_leidas)+(SELECT COUNT(*) FROM fotos_leidas))::int AS leidas
 FROM comprobacion
 `)
  if (!confirmacion?.valida)
    throw new ConflictException("Los avisos han cambiado. Actualiza la bandeja.")
  return NovedadesLeidasSchema.parse({ leidas: confirmacion.leidas })
}
