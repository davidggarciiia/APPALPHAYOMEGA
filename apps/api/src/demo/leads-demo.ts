import { randomUUID } from "node:crypto"

import type { Lead } from "@alpha-omega/shared"

import { antesDeAhora, dia, instante, type ContextoDemo } from "./contexto-demo.js"
import { LEADS_DEMO } from "./seguridad-demo.js"

type LeadDemo = Omit<Lead, "id" | "telefono" | "campana" | "creadoEn" | "contactadoEn"> & {
  creadoEn: Date
  contactadoEn: Date | null
}

/**
 * Personas inventadas del formulario público. Van directas a la base: la API limita cuántas
 * entran por origen y rechaza su teléfono, que es justo lo que las distingue de las reales.
 */
export async function sembrarLeads(ctx: ContextoDemo): Promise<number> {
  const hace = (horas: number): Date => new Date(Date.now() - horas * 3_600_000)
  const el = (dias: number, hora: number, minuto: number): Date =>
    antesDeAhora(instante(dia(ctx, -dias), hora, minuto))
  const leads: LeadDemo[] = [
    {
      nombre: "Laura Benítez",
      intereses: ["prueba", "personal"],
      nivel: "principiante",
      edad: 34,
      origen: "ig",
      estado: "nuevo",
      nota: null,
      creadoEn: hace(0.6),
      contactadoEn: null,
    },
    {
      nombre: "Iván Castaño",
      intereses: ["boxeo"],
      nivel: "intermedio",
      edad: 27,
      origen: "tiktok",
      estado: "nuevo",
      nota: null,
      creadoEn: hace(2.3),
      contactadoEn: null,
    },
    {
      nombre: "Pilar Montero",
      intereses: ["mayores", "readaptacion"],
      nivel: "principiante",
      edad: 63,
      origen: "fb",
      estado: "nuevo",
      nota: null,
      creadoEn: hace(5.1),
      contactadoEn: null,
    },
    {
      nombre: "Sergio Lara",
      intereses: ["preparacion", "nutricion"],
      nivel: "avanzado",
      edad: 31,
      origen: "ig",
      estado: "contactado",
      nota: "Prepara oposiciones de bombero. Viene el martes a las 18:00 a conocer el centro.",
      creadoEn: el(2, 21, 14),
      contactadoEn: el(1, 10, 5),
    },
    {
      nombre: "Marta Lozano",
      intereses: ["personal", "nutricion"],
      nivel: "intermedio",
      edad: 37,
      origen: "ig",
      estado: "cliente",
      nota: "Ya tiene cuenta. Falta prepararle el plan.",
      creadoEn: el(6, 13, 40),
      contactadoEn: el(6, 17, 20),
    },
    {
      nombre: "Rocío Santana",
      intereses: ["prueba"],
      nivel: null,
      edad: null,
      origen: "ig",
      estado: "descartado",
      nota: "Se muda de ciudad en enero.",
      creadoEn: el(9, 23, 2),
      contactadoEn: el(8, 9, 30),
    },
  ]
  const { count } = await ctx.prisma.lead.createMany({
    data: leads.map((lead, i) => ({
      ...lead,
      operacionId: randomUUID(),
      telefono: `${LEADS_DEMO.telefono.startsWith}${101 + i}`,
      campana: LEADS_DEMO.campana,
    })),
  })
  return count
}
