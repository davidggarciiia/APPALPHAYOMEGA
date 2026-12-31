import { z } from "zod"

/**
 * Aplicaciones de IA que el entrenador o el nutricionista conectan a su cuenta (SPEC-ia.md).
 * `local` es un programa en su propio ordenador, como Claude Code.
 */
export const IAS = ["claude", "chatgpt", "local"] as const
export const IaSchema = z.enum(IAS)
export type Ia = z.infer<typeof IaSchema>

export const ConexionIaSchema = z.strictObject({
  id: z.uuid(),
  ia: IaSchema,
  conectadaEn: z.iso.datetime(),
  /** Última vez que la IA renovó su acceso: indica si se sigue usando. */
  usadaEn: z.iso.datetime(),
})
export type ConexionIa = z.infer<typeof ConexionIaSchema>

export const ConexionesIaSchema = z.strictObject({
  /** Lo que se pega en la IA para conectarla. */
  direccion: z.url(),
  conexiones: z.array(ConexionIaSchema),
})
export type ConexionesIa = z.infer<typeof ConexionesIaSchema>
