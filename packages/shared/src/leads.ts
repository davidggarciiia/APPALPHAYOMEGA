import { z } from "zod"

/**
 * Personas interesadas que dejan sus datos en el formulario público (SPEC-leads.md).
 *
 * Todavía no son clientes ni tienen cuenta. Se guarda lo mínimo para escribirles:
 * nada de salud, ni siquiera en texto libre.
 */
export const INTERESES_LEAD = [
  "prueba",
  "personal",
  "boxeo",
  "preparacion",
  "readaptacion",
  "masaje",
  "mayores",
  "nutricion",
] as const
export const InteresLeadSchema = z.enum(INTERESES_LEAD)
export type InteresLead = z.infer<typeof InteresLeadSchema>

export const NIVELES_LEAD = ["principiante", "intermedio", "avanzado"] as const
export const NivelLeadSchema = z.enum(NIVELES_LEAD)
export type NivelLead = z.infer<typeof NivelLeadSchema>

export const ESTADOS_LEAD = ["nuevo", "contactado", "cliente", "descartado"] as const
export const EstadoLeadSchema = z.enum(ESTADOS_LEAD)
export type EstadoLead = z.infer<typeof EstadoLeadSchema>

export const LEADS_POR_PAGINA = 50

/**
 * Teléfono tal como lo escribe la gente («612 34 56 78», «+34 612-345-678», «0034…») en
 * formato internacional. Sin prefijo se entiende español. Devuelve null si no puede serlo.
 */
export function normalizarTelefono(texto: string): string | null {
  const limpio = texto.replace(/[\s().\-/]/g, "")
  const internacional = limpio.replace(/^00/, "+")
  if (/^\+[1-9]\d{7,14}$/.test(internacional)) {
    const espanol = /^\+34(\d*)$/.exec(internacional)
    return espanol && !/^[6-9]\d{8}$/.test(espanol[1]!) ? null : internacional
  }
  if (/^[6-9]\d{8}$/.test(limpio)) return `+34${limpio}`
  if (/^34[6-9]\d{8}$/.test(limpio)) return `+${limpio}`
  return null
}

const TelefonoSchema = z
  .string()
  .max(40)
  .transform((texto, contexto) => {
    const telefono = normalizarTelefono(texto)
    if (telefono) return telefono
    contexto.addIssue({ code: "custom", message: "Escribe un teléfono válido" })
    return z.NEVER
  })

const EtiquetaCampanaSchema = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\p{L}\p{N}_.\- ]+$/u)

/** Lo que envía el formulario público. */
export const CrearLeadSchema = z.strictObject({
  /** Repetir el mismo envío no crea otra persona. */
  operacionId: z.uuid(),
  nombre: z
    .string()
    .trim()
    .min(2, "Escribe tu nombre")
    .max(80)
    .regex(/^[^<>\p{Cc}]*$/u, "Escribe texto sin los signos < y >"),
  telefono: TelefonoSchema,
  intereses: z.array(InteresLeadSchema).min(1, "Elige qué te interesa").max(INTERESES_LEAD.length),
  nivel: NivelLeadSchema.optional(),
  edad: z.number().int().min(14).max(99).optional(),
  origen: EtiquetaCampanaSchema.optional(),
  campana: EtiquetaCampanaSchema.optional(),
  /** Trampa para robots: invisible para las personas. Con contenido no se guarda nada. */
  web: z.string().max(200).optional(),
})
export type CrearLead = z.infer<typeof CrearLeadSchema>

export const LeadSchema = z.strictObject({
  id: z.uuid(),
  nombre: z.string(),
  /** Internacional, con +. */
  telefono: z.string(),
  intereses: z.array(InteresLeadSchema),
  nivel: NivelLeadSchema.nullable(),
  edad: z.number().int().nullable(),
  origen: z.string().nullable(),
  campana: z.string().nullable(),
  estado: EstadoLeadSchema,
  nota: z.string().nullable(),
  creadoEn: z.iso.datetime(),
  /** Primera vez que se le escribió. */
  contactadoEn: z.iso.datetime().nullable(),
})
export type Lead = z.infer<typeof LeadSchema>

export const ConsultarLeadsSchema = z.strictObject({
  estado: EstadoLeadSchema.optional(),
  /** Cursor: la página siguiente empieza después de este lead. */
  despuesDe: z.uuid().optional(),
})
export type ConsultarLeads = z.infer<typeof ConsultarLeadsSchema>

export const ListadoLeadsSchema = z.strictObject({
  leads: z.array(LeadSchema),
  /** Hay más tras el último de esta página. */
  hayMas: z.boolean(),
  recuento: z.strictObject({
    nuevo: z.number().int().nonnegative(),
    contactado: z.number().int().nonnegative(),
    cliente: z.number().int().nonnegative(),
    descartado: z.number().int().nonnegative(),
  }),
})
export type ListadoLeads = z.infer<typeof ListadoLeadsSchema>

export const ActualizarLeadSchema = z
  .strictObject({
    estado: EstadoLeadSchema.optional(),
    nota: z
      .string()
      .trim()
      .max(500)
      .regex(/^[^<>]*$/, "Escribe texto sin los signos < y >")
      // PostgreSQL no admite el carácter nulo.
      .refine((texto) => !texto.includes("\0"))
      .nullable()
      .optional(),
  })
  .refine((datos) => datos.estado !== undefined || datos.nota !== undefined, {
    message: "Indica qué cambia",
  })
export type ActualizarLead = z.infer<typeof ActualizarLeadSchema>
