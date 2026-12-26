import { z } from "zod"
import { ListadoNovedadesSchema } from "./entrenamiento"
import { ListadoAvisosSeguimientoSchema } from "./valoraciones"

export const ContadorNotificacionesSchema = z.strictObject({
  sinLeer: z.number().int().nonnegative(),
})
export type ContadorNotificaciones = z.infer<typeof ContadorNotificacionesSchema>

export const ConsultaNotificacionesEntrenadorSchema = z.strictObject({
  despues: z.uuid().optional(),
})
export type ConsultaNotificacionesEntrenador = z.infer<
  typeof ConsultaNotificacionesEntrenadorSchema
>

export const CLIENTES_POR_PAGINA_AVISOS = 25
export const NOVEDADES_POR_BUZON = 8
export const AVISOS_SEGUIMIENTO_POR_BUZON = 50

/** Sin correo, perfil, prescripciones ni medios. Los recuentos de entrenamiento
 * abarcan todo el historial aunque en la primera página solo viajen ocho. */
const BuzonEntrenadorSchema = z
  .strictObject({
    id: z.uuid(),
    nombre: z.string(),
    entrenamiento: ListadoNovedadesSchema,
    seguimiento: ListadoAvisosSeguimientoSchema,
  })
  .refine(
    ({ id, entrenamiento, seguimiento }) =>
      entrenamiento.novedades.length <= NOVEDADES_POR_BUZON &&
      entrenamiento.novedades.length <= entrenamiento.total &&
      entrenamiento.sinLeer <= entrenamiento.total &&
      entrenamiento.novedades.every((n) => n.clienteId === id && n.tipo !== "sesion_revisada") &&
      seguimiento.avisos.length <= AVISOS_SEGUIMIENTO_POR_BUZON &&
      seguimiento.avisos.every(
        (a) =>
          a.clienteId === id &&
          a.tipo === "fotosRecibidas" &&
          a.autor.id === id &&
          a.destino.tipo === "solicitud" &&
          a.destino.solicitudId === a.id,
      ) &&
      seguimiento.avisos.filter((a) => a.vigente && !a.leidoEn).length === seguimiento.sinLeer,
  )

export const PaginaNotificacionesEntrenadorSchema = z
  .strictObject({
    clientes: z.array(BuzonEntrenadorSchema).max(CLIENTES_POR_PAGINA_AVISOS),
    siguiente: z.uuid().nullable(),
  })
  .refine(
    ({ clientes, siguiente }) =>
      (siguiente === null || siguiente === clientes[clientes.length - 1]?.id) &&
      new Set(clientes.map((cliente) => cliente.id)).size === clientes.length,
  )
export type PaginaNotificacionesEntrenador = z.infer<typeof PaginaNotificacionesEntrenadorSchema>
