import { randomUUID } from "node:crypto"
import { Injectable, NotFoundException } from "@nestjs/common"
import type { Lead as FilaLead } from "@prisma/client"
import {
  LEADS_POR_PAGINA,
  LeadSchema,
  ListadoLeadsSchema,
  type ActualizarLead,
  type ConsultarLeads,
  type CrearLead,
  type Lead,
  type ListadoLeads,
} from "@alpha-omega/shared"

import { conflicto, esCodigoPrisma, invalida } from "../entrenamiento/documentos.js"
import { PrismaService } from "../prisma/prisma.service.js"
import { LimitadorDeEnvios } from "./limitador-envios.service.js"

function publico(fila: FilaLead): Lead {
  return LeadSchema.parse({
    id: fila.id,
    nombre: fila.nombre,
    telefono: fila.telefono,
    intereses: fila.intereses,
    nivel: fila.nivel,
    edad: fila.edad,
    origen: fila.origen,
    campana: fila.campana,
    estado: fila.estado,
    nota: fila.nota,
    creadoEn: fila.creadoEn.toISOString(),
    contactadoEn: fila.contactadoEn?.toISOString() ?? null,
  })
}

/**
 * Nest escribe en el log el error entero, y el de PostgreSQL trae en `meta` la fila
 * rechazada con el nombre y el teléfono. El mensaje no los lleva y basta para investigar.
 */
function sinDatosPersonales(error: unknown): Error {
  return new Error(error instanceof Error ? error.message : "Fallo al guardar un lead")
}

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limitador: LimitadorDeEnvios,
  ) {}

  async recibir(datos: CrearLead, origen: string): Promise<void> {
    this.limitador.admitir(origen)
    if (datos.web) return
    const intereses = [...new Set(datos.intereses)]
    try {
      // Una sola sentencia sobre el índice parcial: dos envíos a la vez del mismo teléfono,
      // o uno mientras el entrenador cambia el estado, no duplican ni pierden nada.
      await this.prisma.$executeRaw`
        INSERT INTO "leads"
          ("id", "operacionId", "nombre", "telefono", "intereses", "nivel", "edad", "origen", "campana")
        VALUES (
          ${randomUUID()}, ${datos.operacionId}, ${datos.nombre}, ${datos.telefono},
          ${intereses}::"InteresLead"[], ${datos.nivel ?? null}::"NivelLead", ${datos.edad ?? null}::int,
          ${datos.origen ?? null}, ${datos.campana ?? null}
        )
        ON CONFLICT ("telefono") WHERE "estado" IN ('nuevo', 'contactado') DO UPDATE SET
          "operacionId" = EXCLUDED."operacionId",
          "nombre" = EXCLUDED."nombre",
          "intereses" = ARRAY(SELECT DISTINCT unnest("leads"."intereses" || EXCLUDED."intereses") ORDER BY 1),
          "nivel" = COALESCE(EXCLUDED."nivel", "leads"."nivel"),
          "edad" = COALESCE(EXCLUDED."edad", "leads"."edad"),
          "origen" = COALESCE(EXCLUDED."origen", "leads"."origen"),
          "campana" = COALESCE(EXCLUDED."campana", "leads"."campana"),
          "estado" = 'nuevo',
          "creadoEn" = EXCLUDED."creadoEn"
        WHERE "leads"."operacionId" <> EXCLUDED."operacionId"`
    } catch (error) {
      // El mismo envío repetido después de cerrarse su lead: ya está guardado.
      if (error instanceof Error && error.message.includes("leads_operacionId_key")) return
      throw sinDatosPersonales(error)
    }
  }

  async listar(consulta: ConsultarLeads): Promise<ListadoLeads> {
    const ultimo = consulta.despuesDe
      ? await this.prisma.lead.findUnique({ where: { id: consulta.despuesDe } })
      : undefined
    if (ultimo === null)
      throw invalida("La página pedida ya no es válida. Vuelve a cargar la lista.")
    const [filas, grupos] = await Promise.all([
      this.prisma.lead.findMany({
        where: {
          estado: consulta.estado,
          ...(ultimo && {
            OR: [
              { creadoEn: { lt: ultimo.creadoEn } },
              { creadoEn: ultimo.creadoEn, id: { lt: ultimo.id } },
            ],
          }),
        },
        orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
        take: LEADS_POR_PAGINA + 1,
      }),
      this.prisma.lead.groupBy({ by: ["estado"], _count: true }),
    ])
    const recuento = { nuevo: 0, contactado: 0, cliente: 0, descartado: 0 }
    for (const grupo of grupos) recuento[grupo.estado] = grupo._count
    return ListadoLeadsSchema.parse({
      leads: filas.slice(0, LEADS_POR_PAGINA).map(publico),
      hayMas: filas.length > LEADS_POR_PAGINA,
      recuento,
    })
  }

  async actualizar(id: string, datos: ActualizarLead): Promise<Lead> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (datos.estado === "contactado")
          await tx.lead.updateMany({
            where: { id, contactadoEn: null },
            data: { contactadoEn: new Date() },
          })
        const fila = await tx.lead.update({
          where: { id },
          data: { estado: datos.estado, nota: datos.nota === "" ? null : datos.nota },
        })
        return publico(fila)
      })
    } catch (error) {
      if (esCodigoPrisma(error, "P2025")) throw new NotFoundException("Lead no encontrado")
      // Reabrir un lead cerrado choca si esa persona ha vuelto a escribir entretanto.
      if (esCodigoPrisma(error, "P2002"))
        throw conflicto("estado_incompatible", "Esta persona ya tiene otra solicitud abierta")
      throw sinDatosPersonales(error)
    }
  }

  async borrar(id: string): Promise<void> {
    const { count } = await this.prisma.lead.deleteMany({ where: { id } })
    if (count === 0) throw new NotFoundException("Lead no encontrado")
  }
}
