import { z } from "zod"
import { ComparacionRevisionSchema } from "./comparacion-revision"
import {
  ComentarioSesionSchema,
  ResultadoEntrenamientoSchema,
  SesionEntrenadorSchema,
} from "./entrenamiento"
import { MolestiaSchema } from "./molestias"

export const PREFERENCIA_REVISION = "revision-entrenador"

const Cabecera = SesionEntrenadorSchema.omit({ prescripcion: true }).extend({
  nombreCliente: z.string().trim().min(1),
})
const Pendiente = Cabecera.extend({ enviadoEn: z.null() })

/** Al repetir una consulta pendiente solo viaja la cabecera si el dispositivo
 * conserva esa misma pauta. Tras el envío la pauta viaja dentro del resultado. */
export const RevisionEntrenadorSchema = z
  .discriminatedUnion("vista", [
    z.strictObject({
      vista: z.literal("pendiente"),
      sesion: Pendiente.extend({ prescripcion: SesionEntrenadorSchema.shape.prescripcion }),
    }),
    z.strictObject({ vista: z.literal("vigente"), sesion: Pendiente }),
    z.strictObject({
      vista: z.literal("enviada"),
      sesion: Cabecera.extend({ enviadoEn: z.iso.datetime(), permiteAjuste: z.literal(false) }),
      resultado: ResultadoEntrenamientoSchema,
      comentarios: z.array(ComentarioSesionSchema),
      molestias: z.array(MolestiaSchema),
      comparacion: ComparacionRevisionSchema,
    }),
  ])
  .refine((lectura) => {
    if (lectura.vista !== "enviada") return true
    const { sesion, resultado, comparacion, comentarios, molestias } = lectura
    const { id, clienteId } = sesion.agenda
    if (
      resultado.sesionId !== id ||
      resultado.revisionPrescripcion !== sesion.revisionPrescripcion ||
      resultado.enviadoEn !== sesion.enviadoEn ||
      comparacion.sesionId !== id ||
      comparacion.revisionPrescripcion !== sesion.revisionPrescripcion ||
      comentarios.some((c) => c.sesionId !== id) ||
      molestias.some((m) => m.sesionId !== id || m.clienteId !== clienteId)
    )
      return false
    // Una marca pertenece a la serie real de un bloque principal, incluso si
    // el mismo ejercicio también figuraba en el calentamiento o el circuito.
    const movimientos = new Set<string>()
    return comparacion.ejercicios.every((m) => {
      if (movimientos.has(m.ejercicioId)) return false
      movimientos.add(m.ejercicioId)
      return resultado.prescripcion.ejercicios.some(
        (e) =>
          e.ejercicioId === m.ejercicioId &&
          (e.seccion ?? "principal") === "principal" &&
          e.series.some((s) => s.id === m.serieId),
      )
    })
  })
export type RevisionEntrenador = z.infer<typeof RevisionEntrenadorSchema>
export const LecturaRevisionSchema = RevisionEntrenadorSchema.or(SesionEntrenadorSchema)
export type LecturaRevision = z.infer<typeof LecturaRevisionSchema>
