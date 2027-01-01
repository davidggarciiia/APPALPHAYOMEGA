import { Injectable, NotFoundException } from "@nestjs/common"
import {
  RutinaGuardadaSchema,
  ResumenRutinaSchema,
  type ResumenRutinas,
  PatronRutinaSchema,
  type ConsultarRutinas,
  type EditarRutina,
  type GuardarRutina,
  type ListadoRutinas,
  type RutinaGuardada,
} from "@alpha-omega/shared"
import type { RutinaGuardada as FilaRutina } from "@prisma/client"
import { PrismaService } from "../prisma/prisma.service.js"
import { catalogoParaPrescribir, conflicto, leerDocumento } from "./documentos.js"

@Injectable()
export class RutinasService {
  constructor(private readonly prisma: PrismaService) {}
  private publica(fila: FilaRutina): RutinaGuardada {
    return RutinaGuardadaSchema.parse({
      id: fila.id,
      nombre: fila.nombre,
      revision: fila.revision,
      patron: leerDocumento(fila.patron, PatronRutinaSchema, fila.version),
    })
  }
  async listar(creadorId: string, consulta: ConsultarRutinas): Promise<ListadoRutinas> {
    const where = { creadorId, nombre: { contains: consulta.buscar, mode: "insensitive" as const } }
    const [filas, total] = await this.prisma.$transaction([
      this.prisma.rutinaGuardada.findMany({
        where,
        orderBy: [{ nombre: "asc" }, { id: "asc" }],
        skip: consulta.desplazamiento,
        take: consulta.limite,
      }),
      this.prisma.rutinaGuardada.count({ where }),
    ])
    return { rutinas: filas.map((fila) => this.publica(fila)), total }
  }
  /** Solo se abre el JSON de las filas de esta página. El total se conserva incluso tras la última. */
  async resumir(creadorId: string, consulta: ConsultarRutinas): Promise<ResumenRutinas> {
    const { buscar, limite, desplazamiento } = consulta
    const filas = await this.prisma.$queryRaw<
      {
        total: number
        id: string | null
        nombre: string
        revision: number
        version: number
        sesiones: unknown
      }[]
    >`
      WITH candidatas AS MATERIALIZED (
        SELECT id, nombre FROM "rutinas_guardadas"
        WHERE "creadorId" = ${creadorId} AND nombre ILIKE ${"%" + buscar + "%"}
      ), pagina AS (
        SELECT id, nombre FROM candidatas ORDER BY nombre, id LIMIT ${limite} OFFSET ${desplazamiento}
      )
      SELECT n.total, p.id, p.nombre, r.revision, r.version,
        (SELECT jsonb_agg(jsonb_build_object(
           'nombre', s.datos->'nombre',
           'diaSemana', s.datos->'diaSemana',
           'ejercicios', jsonb_array_length(s.datos->'ejercicios')
         ) ORDER BY s.posicion)
         FROM jsonb_array_elements(r.patron->'sesiones') WITH ORDINALITY AS s(datos,posicion)
        ) AS sesiones
      FROM (SELECT count(*)::int AS total FROM candidatas) n
      LEFT JOIN pagina p ON TRUE
      LEFT JOIN "rutinas_guardadas" r ON r.id=p.id
      ORDER BY p.nombre, p.id
    `
    return {
      total: filas[0]?.total ?? 0,
      rutinas: filas.flatMap(({ id, nombre, revision, version, sesiones }) =>
        id === null
          ? []
          : [leerDocumento({ id, nombre, revision, sesiones }, ResumenRutinaSchema, version)],
      ),
    }
  }
  async leer(creadorId: string, id: string): Promise<RutinaGuardada> {
    const fila = await this.prisma.rutinaGuardada.findUnique({ where: { id, creadorId } })
    if (!fila) throw new NotFoundException("Rutina no disponible")
    return this.publica(fila)
  }
  async guardar(creadorId: string, datos: GuardarRutina): Promise<RutinaGuardada> {
    return this.prisma.$transaction(async (tx) => {
      await catalogoParaPrescribir(
        tx,
        datos.patron.sesiones.flatMap((sesion) => sesion.ejercicios),
      )
      return this.publica(
        await tx.rutinaGuardada.create({
          data: { creadorId, nombre: datos.nombre, patron: datos.patron },
        }),
      )
    })
  }
  async editar(creadorId: string, id: string, datos: EditarRutina): Promise<RutinaGuardada> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "rutinas_guardadas" WHERE "id" = ${id} AND "creadorId"=${creadorId} FOR UPDATE`
      const fila = await tx.rutinaGuardada.findUnique({ where: { id, creadorId } })
      if (!fila) throw new NotFoundException("Rutina no disponible")
      this.publica(fila)
      if (fila.revision !== datos.revision)
        throw conflicto("revision_obsoleta", "La rutina ha cambiado. Recarga antes de guardar.")
      await catalogoParaPrescribir(
        tx,
        datos.patron.sesiones.flatMap((sesion) => sesion.ejercicios),
      )
      return this.publica(
        await tx.rutinaGuardada.update({
          where: { id, creadorId },
          data: { nombre: datos.nombre, patron: datos.patron, revision: { increment: 1 } },
        }),
      )
    })
  }
}
