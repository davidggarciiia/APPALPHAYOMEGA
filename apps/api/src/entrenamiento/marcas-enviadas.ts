import { InternalServerErrorException } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import {
  mejorSerieDeSesion,
  EjercicioPrescritoSchema,
  ResultadoSerieSchema,
  type SerieRegistradaRepeticiones,
} from "@alpha-omega/shared"
import { z } from "zod"
import type { PrismaService } from "../prisma/prisma.service.js"
import { leerDocumento } from "./documentos.js"

type Fila = {
  id: string
  clienteId: string
  fecha: string
  version: number
  cambio: string
  documento: string | null
}

type Marcas = {
  enviadoEn: string
  ejercicios: { ejercicioId: string; nombre: string; mejor: SerieRegistradaRepeticiones | null }[]
}

type Entrada = Marcas & { clienteId: string; cambio: string }

// El envío valida el documento completo. Para esta vista se valida exclusivamente
// la proyección leída, con los mismos tipos y límites que la prescripción.
const campos = EjercicioPrescritoSchema.shape
const LecturaMarcas = z.object({
  enviadoEn: z.iso.datetime(),
  ejercicios: z
    .array(
      z.object({
        ejercicioId: campos.ejercicioId,
        nombre: campos.nombre,
        mejor: ResultadoSerieSchema.nullable(),
      }),
    )
    .max(40),
})

function extraer(documento: string, version: number): Marcas {
  const resultado = leerDocumento(JSON.parse(documento), LecturaMarcas, version)
  // Una misma ficha puede aparecer dos veces en la parte principal. El orden
  // prescrito decide los empates, incluso si el cliente envió las filas desordenadas.
  const agrupados = new Map<string, { nombre: string; series: SerieRegistradaRepeticiones[] }>()
  for (const { ejercicioId, nombre, mejor } of resultado.ejercicios) {
    const grupo = agrupados.get(ejercicioId) ?? { nombre, series: [] }
    if (mejor?.hecha && mejor.valores.tipoMedicion === "repeticiones") {
      grupo.series.push({ ...mejor.valores, serieId: mejor.serieId, hecha: true })
    }
    agrupados.set(ejercicioId, grupo)
  }
  return {
    enviadoEn: resultado.enviadoEn,
    // También se registra una sesión sin marca para no prolongar una racha.
    ejercicios: Array.from(agrupados, ([ejercicioId, { nombre, series }]) => ({
      ejercicioId,
      nombre,
      mejor: mejorSerieDeSesion(series),
    })),
  }
}

const MAX_SESIONES = 4096
const DURACION_MS = 5 * 60_000

/**
 * Cada petición vuelve a comprobar en PostgreSQL el conjunto de sesiones enviadas,
 * su propietario y su fecha. Durante unos minutos solo se reutiliza el cálculo por
 * ejercicio de las filas que siguen en el mismo estado. No se conservan resultados
 * completos, notas, borradores ni respuestas HTTP. No hace falta invalidar al editar
 * una sesión: cada UPDATE cambia la versión de fila (xmin) observada en esa lectura.
 */
export class MarcasEnviadas {
  private anteriores = new Map<string, Entrada>()
  private purga?: NodeJS.Timeout

  vaciar(): void {
    clearTimeout(this.purga)
    this.purga = undefined
    this.anteriores = new Map()
  }

  async leer(
    prisma: PrismaService,
    clientes: string[],
    hasta: string,
  ): Promise<Array<Marcas & Pick<Fila, "id" | "clienteId" | "fecha">>> {
    // Esta referencia pertenece a la consulta, aunque otra termine o caduque mientras tanto.
    const previas = this.anteriores
    const permitidos = new Set(clientes)
    const versiones: Record<string, string> = Object.create(null)
    for (const [id, entrada] of previas) {
      if (permitidos.has(entrada.clienteId)) versiones[id] = entrada.cambio
    }
    const filas = await prisma.$queryRaw<Fila[]>(Prisma.sql`
      SELECT s.id, s."clienteId", s.version, s.xmin::text AS cambio,
             to_char(a."fechaActual", 'YYYY-MM-DD') AS fecha,
             CASE WHEN (${JSON.stringify(versiones)}::jsonb ->> s.id) = s.xmin::text THEN NULL ELSE json_build_object(
               'enviadoEn', s.resultado->'enviadoEn',
               'ejercicios', (
                 SELECT COALESCE(json_agg(m ORDER BY m.orden), '[]'::json)
                 FROM (
                   -- Una fila por posición de la pauta, incluso sin series válidas.
                   -- Mismo orden que mejorSerieDeSesion. El RIR no desempata.
                   SELECT DISTINCT ON (e.orden)
                     e.orden, e.d->>'ejercicioId' AS "ejercicioId", e.d->>'nombre' AS nombre,
                     r.d AS mejor
                   FROM jsonb_array_elements(s.resultado #> '{prescripcion,ejercicios}')
                     WITH ORDINALITY AS e(d, orden)
                   LEFT JOIN LATERAL jsonb_array_elements(e.d->'series')
                     WITH ORDINALITY AS p(d, orden) ON true
                   LEFT JOIN jsonb_array_elements(s.resultado->'series') AS r(d)
                     ON r.d->>'serieId' = p.d->>'id'
                     AND r.d @> '{"hecha":true,"valores":{"tipoMedicion":"repeticiones"}}'::jsonb
                     AND (r.d #>> '{valores,pesoKg}')::float8 > 0
                     AND (r.d #>> '{valores,repeticiones}')::int > 0
                   WHERE e.d->>'compuesto' = 'true'
                     AND COALESCE(e.d->>'seccion', 'principal') = 'principal'
                   ORDER BY e.orden, (r.d #>> '{valores,pesoKg}')::float8 DESC NULLS LAST,
                     (r.d #>> '{valores,repeticiones}')::int DESC NULLS LAST, p.orden
                 ) m
               )
             )::text END AS documento
      FROM sesiones_entrenamiento s
      JOIN sesiones_programadas a ON a.id = s.id AND a."clienteId" = s."clienteId"
      WHERE s."clienteId" IN (${Prisma.join(clientes)})
        AND s."enviadoEn" IS NOT NULL AND s.resultado IS NOT NULL
        AND a."fechaActual" < ${hasta}::date
      ORDER BY a."fechaActual", s.id
    `)
    const siguientes = new Map<string, Entrada>()
    const marcas = filas.map(({ id, clienteId, cambio, version, documento, fecha }, indice) => {
      const entrada =
        documento === null ? previas.get(id) : { ...extraer(documento, version), clienteId, cambio }
      if (!entrada || entrada.clienteId !== clienteId || entrada.cambio !== cambio)
        throw new InternalServerErrorException("No se pudo reconstruir el historial de fuerza")
      if (indice >= filas.length - MAX_SESIONES) siguientes.set(id, entrada)
      return { id, clienteId, fecha, enviadoEn: entrada.enviadoEn, ejercicios: entrada.ejercicios }
    })
    this.anteriores = siguientes
    this.purga ??= setTimeout(() => this.vaciar(), DURACION_MS).unref()
    return marcas
  }
}
