import {
  IndiceEjerciciosSchema,
  type BuscarEjercicios,
  type IndiceEjercicios,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import type { PrismaService } from "../prisma/prisma.service.js"

/** El índice y el detalle se ordenan con la misma prioridad y el mismo desempate. */
async function pagina(filtros: BuscarEjercicios): Promise<Prisma.Sql> {
  const condiciones = [Prisma.sql`TRUE`]
  if (filtros.estado !== "todos")
    condiciones.push(Prisma.sql`e.estado = ${filtros.estado}::"EstadoEjercicio"`)
  if (filtros.grupoPrincipal)
    condiciones.push(Prisma.sql`e."grupoPrincipal" = ${filtros.grupoPrincipal}::"GrupoMuscular"`)
  if (filtros.grupo)
    condiciones.push(Prisma.sql`(
    e."grupoPrincipal" = ${filtros.grupo}::"GrupoMuscular" OR EXISTS (
      SELECT 1 FROM grupos_secundarios_de_ejercicio s
      WHERE s."ejercicioId" = e.id AND s.grupo = ${filtros.grupo}::"GrupoMuscular"
    )
  )`)
  const donde = Prisma.join(condiciones, " AND ")
  // El diccionario de nombres alternativos solo se carga si se escribe texto.
  const coincidencias = filtros.buscar
    ? (await import("./busqueda.js")).coincidenciasPorNombre(filtros.buscar, donde)
    : Prisma.sql`SELECT e.id, e."nombreNormalizado" AS nombre, 0 AS prioridad
                 FROM ejercicios e WHERE ${donde}`
  // Sin texto ni subconsultas puede usarse el índice de nombres para la primera página
  // y contar por separado sin copiar toda la tabla. Con búsqueda, plegar una sola vez.
  const simple = !filtros.buscar && !filtros.grupo
  const modo = simple ? Prisma.sql`NOT MATERIALIZED` : Prisma.empty
  return Prisma.sql`WITH coincidencias AS ${modo} (${coincidencias}), pagina AS (
    SELECT id, nombre, prioridad FROM coincidencias ORDER BY prioridad, nombre, id
    LIMIT ${filtros.limite} OFFSET ${filtros.desplazamiento}
  )`
}

export async function idsPorPagina(filtros: BuscarEjercicios): Promise<Prisma.Sql> {
  return Prisma.sql`${await pagina(filtros)}
    SELECT ARRAY(SELECT id FROM pagina ORDER BY prioridad, nombre, id) AS ids,
           (SELECT count(*)::int FROM coincidencias) AS total`
}

/**
 * Una lectura conserva la misma vista del catálogo para el total, los permisos y
 * los grupos. Solo se buscan los secundarios de la página visible. El agregado
 * sin GROUP BY devuelve el total incluso si el desplazamiento supera el final.
 */
export async function leerIndice(
  prisma: PrismaService,
  filtros: BuscarEjercicios,
): Promise<IndiceEjercicios> {
  const [indice] = await prisma.$queryRaw<unknown[]>`${await pagina(filtros)}
    SELECT (SELECT count(*)::int FROM coincidencias) AS total,
      COALESCE(json_agg(json_build_object(
        'id', e.id, 'nombre', e.nombre, 'grupoPrincipal', e."grupoPrincipal",
        'estado', e.estado, 'gruposSecundarios',
        ARRAY(SELECT s.grupo FROM grupos_secundarios_de_ejercicio s
              WHERE s."ejercicioId" = e.id ORDER BY s.grupo)
      ) ORDER BY p.prioridad, p.nombre, p.id), '[]'::json) AS ejercicios
    FROM pagina p JOIN ejercicios e ON e.id = p.id`
  return IndiceEjerciciosSchema.parse(indice)
}
