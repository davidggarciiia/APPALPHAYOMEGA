import { IndiceEjerciciosSchema, type IndiceEjercicios } from "@alpha-omega/shared"
import type { PrismaService } from "../prisma/prisma.service.js"

/**
 * Una aparición por plan o plantilla, aunque se repita en varios días o semanas.
 * Primero se acota la lectura del autor. Solo salen de la base las filas visibles
 * del catálogo. No se cargan resultados, nombres de clientes, notas ni series.
 */
export async function ejerciciosFrecuentes(
  prisma: PrismaService,
  entrenadorId: string,
): Promise<IndiceEjercicios> {
  const ejercicios = await prisma.$queryRaw<unknown[]>`
    WITH documentos AS (
      (SELECT "patron", "creadoEn" AS fecha
       FROM "planes_entrenamiento" WHERE "creadorId" = ${entrenadorId}
       ORDER BY "creadoEn" DESC, id DESC LIMIT 12)
      UNION ALL
      (SELECT "patron", "actualizadoEn" AS fecha
       FROM "rutinas_guardadas" WHERE "creadorId" = ${entrenadorId}
       ORDER BY "actualizadoEn" DESC, id DESC LIMIT 12)
    ), usos AS (
      SELECT movimiento.id, count(*) AS veces, max(d.fecha) AS ultima
      FROM documentos d
      CROSS JOIN LATERAL (
        SELECT DISTINCT jsonb_array_elements_text(
          jsonb_path_query_array(d.patron, '$.sesiones[*].ejercicios[*].ejercicioId')
        ) AS id
      ) movimiento
      GROUP BY movimiento.id
    )
    SELECT e.id, e.nombre, e."grupoPrincipal"::text, e.estado::text,
      ARRAY(SELECT s.grupo::text FROM "grupos_secundarios_de_ejercicio" s
            WHERE s."ejercicioId" = e.id ORDER BY s.grupo) AS "gruposSecundarios"
    FROM usos u
    INNER JOIN "ejercicios" e ON e.id = u.id AND e.estado = 'publicado'
    ORDER BY u.veces DESC, u.ultima DESC, e."nombreNormalizado", e.id
    LIMIT 24
  `
  return IndiceEjerciciosSchema.parse({ ejercicios, total: ejercicios.length })
}
