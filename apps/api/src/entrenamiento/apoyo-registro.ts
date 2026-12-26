import {
  aceptaProgresion,
  ApoyoRegistroSchema,
  incrementoDesdeResultado,
  ResultadoEntrenamientoSchema,
  type Anterior,
  type ApoyoRegistro,
  type EjercicioPrescrito,
  type Prescripcion,
  type ResultadoEntrenamiento,
} from "@alpha-omega/shared"
import { Prisma } from "@prisma/client"
import type { PrismaService } from "../prisma/prisma.service.js"
import type { FilaSesion } from "./sesiones.service.js"
import { leerDocumento } from "./documentos.js"
import { marcaAnterior } from "./marcas-anteriores.js"

type Historico = {
  resultado: Prisma.JsonValue
  version: number
  paraMarca: string[]
  paraProgresion: string[]
}

function marcaDelBloque(
  actual: EjercicioPrescrito,
  pauta: Prescripcion,
  anterior?: ResultadoEntrenamiento,
): Anterior | undefined {
  if (!anterior) return undefined
  const coincide = (e: EjercicioPrescrito) =>
    e.ejercicioId === actual.ejercicioId &&
    (e.seccion ?? "principal") === (actual.seccion ?? "principal")
  // Dos apariciones en el mismo bloque no tienen una correspondencia histórica inequívoca.
  if (pauta.ejercicios.filter(coincide).length !== 1) return undefined
  const mismaSeccion = anterior.prescripcion.ejercicios.filter(coincide)
  if (mismaSeccion.length !== 1) return undefined
  return marcaAnterior(anterior, actual.ejercicioId, mismaSeccion)
}

/**
 * La referencia de peso usa el envío más reciente del ejercicio. La progresión
 * respeta el orden por fecha de agenda dentro de los últimos 60 envíos. No hace falta
 * entregar esos 60 resultados al teléfono ni leer una ficha por cada movimiento.
 */
export async function apoyoRegistro(
  prisma: PrismaService,
  fila: FilaSesion,
  pauta: Prescripcion,
): Promise<ApoyoRegistro> {
  const ids = [...new Set(pauta.ejercicios.map((e) => e.ejercicioId))]
  const subidas = pauta.ejercicios
    .filter((e) => aceptaProgresion(e, pauta))
    .map((e) => e.ejercicioId)
  const [grupos, envios] = await Promise.all([
    prisma.ejercicio.findMany({
      where: { id: { in: ids }, estado: "publicado" },
      select: { id: true, grupoPrincipal: true },
    }),
    prisma.$queryRaw<Historico[]>(Prisma.sql`
      WITH recientes AS (
        SELECT s."id",s."enviadoEn"
        FROM "sesiones_entrenamiento" s
        WHERE s."clienteId"=${fila.clienteId}
          AND s."enviadoEn" IS NOT NULL AND s."resultado" IS NOT NULL
        ORDER BY s."enviadoEn" DESC, s."id" ASC
        LIMIT 60
      ), ultimas AS (
        SELECT DISTINCT ON (r."ejercicioId") r."ejercicioId", s."id"
        FROM "referencias_ejercicio" r
        JOIN "sesiones_entrenamiento" s ON s."id" = r."sesionId"
        WHERE r."ejercicioId" IN (${Prisma.join(ids)})
          AND s."clienteId" = ${fila.clienteId} AND s."id" <> ${fila.id}
          AND s."enviadoEn" IS NOT NULL AND s."resultado" IS NOT NULL
        ORDER BY r."ejercicioId", s."enviadoEn" DESC, s."id" DESC
      ), progresion AS (
        SELECT DISTINCT ON (r."ejercicioId") r."ejercicioId", s."id"
        FROM recientes s
        JOIN "referencias_ejercicio" r ON r."sesionId" = s."id"
        JOIN "sesiones_programadas" a ON a."id" = s."id"
        WHERE ${subidas.length ? Prisma.sql`r."ejercicioId" IN (${Prisma.join(subidas)})` : Prisma.sql`FALSE`}
          AND s."id" <> ${fila.id} AND a."fechaActual" <= ${fila.agenda.fechaActual}
        ORDER BY r."ejercicioId", a."fechaActual" DESC, s."enviadoEn" DESC, s."id" ASC
      ), requeridas AS (
        SELECT "id","ejercicioId", TRUE AS marca FROM ultimas
        UNION ALL
        SELECT "id","ejercicioId", FALSE AS marca FROM progresion
      )
      SELECT s."resultado", s."version",
        COALESCE(array_agg(r."ejercicioId") FILTER (WHERE r.marca), ARRAY[]::text[]) AS "paraMarca",
        COALESCE(array_agg(r."ejercicioId") FILTER (WHERE NOT r.marca), ARRAY[]::text[]) AS "paraProgresion"
      FROM requeridas r JOIN "sesiones_entrenamiento" s ON s."id"=r."id"
      GROUP BY s."id"
    `),
  ])
  const zonas = new Map(grupos.map((e) => [e.id, e.grupoPrincipal]))
  const marcas = new Map<string, ResultadoEntrenamiento>()
  const historial = new Map<string, ResultadoEntrenamiento>()
  for (const envio of envios) {
    const resultado = leerDocumento(envio.resultado, ResultadoEntrenamientoSchema, envio.version)
    for (const id of envio.paraMarca) marcas.set(id, resultado)
    for (const id of envio.paraProgresion) historial.set(id, resultado)
  }
  return ApoyoRegistroSchema.parse({
    sesionId: fila.id,
    revisionPrescripcion: fila.revisionPrescripcion,
    fechaActual: fila.agenda.fechaActual.toISOString().slice(0, 10),
    ejercicios: pauta.ejercicios.map((e) => {
      const grupoPrincipal = zonas.get(e.ejercicioId)
      const previa = historial.get(e.ejercicioId)
      const incrementoKg = previa ? incrementoDesdeResultado(e, previa, grupoPrincipal) : undefined
      return {
        ejercicioId: e.ejercicioId,
        ejercicioPrescritoId: e.id,
        grupoPrincipal,
        anterior: marcaDelBloque(e, pauta, marcas.get(e.ejercicioId)),
        incrementoKg,
      }
    }),
  })
}
