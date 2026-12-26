import { InternalServerErrorException } from "@nestjs/common"
import { Prisma } from "@prisma/client"
import {
  mejorSerieDeSesion,
  EjercicioPrescritoSchema,
  ResultadoSerieSchema,
  type SerieRegistrada,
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
  prescripcion: z.object({
    ejercicios: z
      .array(
        z.object({
          ejercicioId: campos.ejercicioId,
          nombre: campos.nombre,
          compuesto: campos.compuesto,
          seccion: campos.seccion,
          series: z.array(z.object({ id: z.uuid() })).max(30),
        }),
      )
      .max(40),
  }),
  series: z.array(ResultadoSerieSchema).max(1200),
})

function extraer(documento: string, version: number): Marcas {
  const resultado = leerDocumento(JSON.parse(documento), LecturaMarcas, version)
  const hechas = new Map<string, SerieRegistrada>()
  for (const serie of resultado.series) {
    if (serie.hecha && serie.valores.tipoMedicion === "repeticiones")
      hechas.set(serie.serieId, { ...serie.valores, serieId: serie.serieId, hecha: true })
  }
  const agrupados = new Map<string, { nombre: string; series: SerieRegistrada[] }>()
  for (const ejercicio of resultado.prescripcion.ejercicios) {
    if (!ejercicio.compuesto || (ejercicio.seccion ?? "principal") !== "principal") continue
    const grupo = agrupados.get(ejercicio.ejercicioId) ?? { nombre: ejercicio.nombre, series: [] }
    for (const prescrita of ejercicio.series) {
      const hecha = hechas.get(prescrita.id)
      if (hecha) grupo.series.push(hecha)
    }
    agrupados.set(ejercicio.ejercicioId, grupo)
  }
  return {
    enviadoEn: resultado.enviadoEn,
    // También se registra una sesión sin marca: rompe una racha de progresión.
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
               'prescripcion', json_build_object('ejercicios',jsonb_path_query_array(
                 s.resultado, '$.prescripcion.ejercicios[*] ? (@.compuesto == true && (!exists(@.seccion) || @.seccion == "principal"))'
               )),
               'series', jsonb_path_query_array(
                 s.resultado, '$.series[*] ? (@.hecha == true && @.valores.tipoMedicion == "repeticiones")'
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
