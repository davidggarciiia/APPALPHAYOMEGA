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

function soloPropios({ id, entrenamiento, seguimiento }: z.infer<typeof CamposBuzon>) {
  return (
    entrenamiento.novedades.every((n) => n.clienteId === id && n.tipo !== "sesion_revisada") &&
    seguimiento.avisos.every(
      (a) =>
        a.clienteId === id &&
        a.tipo === "fotosRecibidas" &&
        a.autor.id === id &&
        a.destino.tipo === "solicitud" &&
        a.destino.solicitudId === a.id,
    )
  )
}

function cursorCorrecto({
  clientes,
  siguiente,
}: {
  clientes: { id: string }[]
  siguiente: string | null
}) {
  return (
    (siguiente === null || siguiente === clientes[clientes.length - 1]?.id) &&
    new Set(clientes.map((cliente) => cliente.id)).size === clientes.length
  )
}

/** Sin correo, perfil, prescripciones ni medios. Los recuentos de entrenamiento
 * abarcan todo el historial aunque en la primera página solo viajen ocho. */
const CamposBuzon = z.strictObject({
  id: z.uuid(),
  nombre: z.string(),
  entrenamiento: ListadoNovedadesSchema,
  seguimiento: ListadoAvisosSeguimientoSchema,
})

const BuzonEntrenadorSchema = CamposBuzon.refine(soloPropios).refine(
  ({ entrenamiento, seguimiento }) =>
    entrenamiento.novedades.length <= NOVEDADES_POR_BUZON &&
    entrenamiento.novedades.length <= entrenamiento.total &&
    entrenamiento.sinLeer <= entrenamiento.total &&
    seguimiento.avisos.length <= AVISOS_SEGUIMIENTO_POR_BUZON &&
    seguimiento.avisos.filter((a) => a.vigente && !a.leidoEn).length === seguimiento.sinLeer,
)

export const PaginaNotificacionesEntrenadorSchema = z
  .strictObject({
    clientes: z.array(BuzonEntrenadorSchema).max(CLIENTES_POR_PAGINA_AVISOS),
    siguiente: z.uuid().nullable(),
  })
  .refine(cursorCorrecto)
export type PaginaNotificacionesEntrenador = z.infer<typeof PaginaNotificacionesEntrenadorSchema>

export const PREFERENCIA_RESUMEN_AVISOS = "resumen-avisos"
export const CLIENTES_POR_RESUMEN_AVISOS = 100

// Si hay actividad viaja exactamente una muestra del canal. El contador puede
// incluir avisos anteriores, pero nunca contradecir el estado de la muestra.
function muestra(total: number, sinLeer: number, filas: number, pendiente: boolean) {
  const minimo = pendiente ? 1 : 0
  return filas === Math.min(1, total) && sinLeer >= minimo && sinLeer <= total - filas + minimo
}

const ResumenBuzon = CamposBuzon.extend({
  seguimiento: ListadoAvisosSeguimientoSchema.extend({
    total: z.number().int().min(0).max(AVISOS_SEGUIMIENTO_POR_BUZON),
  }),
})
  .refine(soloPropios)
  .refine(({ entrenamiento, seguimiento }) => {
    const foto = seguimiento.avisos[0]
    return (
      muestra(
        entrenamiento.total,
        entrenamiento.sinLeer,
        entrenamiento.novedades.length,
        entrenamiento.novedades[0]?.leidaEn === null,
      ) &&
      muestra(
        seguimiento.total,
        seguimiento.sinLeer,
        seguimiento.avisos.length,
        !!foto?.vigente && foto.leidoEn === null,
      )
    )
  })

/** La primera novedad y la primera entrega de fotos son las más recientes
 * de cada canal. Los historiales siguen en los listados por cliente. */
export const PaginaResumenAvisosSchema = z
  .strictObject({
    resumen: z.literal(true),
    clientes: z.array(ResumenBuzon).max(CLIENTES_POR_RESUMEN_AVISOS),
    siguiente: z.uuid().nullable(),
  })
  .refine(cursorCorrecto)
export type PaginaResumenAvisos = z.infer<typeof PaginaResumenAvisosSchema>

const CanalLeidoSchema = z.strictObject({ ultimaId: z.uuid(), total: z.int().positive() })

/** Se envía la cabecera observada de cada canal pendiente. Un cambio de
 * contenido invalida el lote para no leer avisos nuevos sin haberlos visto. */
export const MarcarBandejaSchema = z.strictObject({
  clientes: z
    .array(
      z
        .strictObject({
          id: z.uuid(),
          entrenamiento: CanalLeidoSchema.nullable(),
          fotos: CanalLeidoSchema.extend({
            total: z.int().min(1).max(AVISOS_SEGUIMIENTO_POR_BUZON),
          }).nullable(),
        })
        .refine((c) => !!(c.entrenamiento || c.fotos)),
    )
    .min(1)
    .max(CLIENTES_POR_RESUMEN_AVISOS)
    .refine((filas) => new Set(filas.map((f) => f.id)).size === filas.length),
})
export type MarcarBandeja = z.infer<typeof MarcarBandejaSchema>
