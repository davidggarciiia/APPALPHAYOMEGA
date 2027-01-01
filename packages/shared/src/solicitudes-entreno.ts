import { z } from "zod"
import { ServicioConBonoSchema } from "./bonos"
import { ConsultarHuecosSchema, HuecoDisponibilidadSchema } from "./disponibilidad"

const Fecha = ConsultarHuecosSchema.shape.desde
const Texto = z.string().trim().min(1).max(300)

/** El cliente propone un día y un momento; la hora exacta la pone el entrenador al aceptar. */
export const FranjaEntrenoSchema = z.enum(["manana", "mediodia", "tarde", "cualquiera"])
export type FranjaEntreno = z.infer<typeof FranjaEntrenoSchema>

/** Con cuánta antelación se puede pedir. */
export const DIAS_PARA_PEDIR_ENTRENO = 60

export const PedirEntrenoSchema = z.strictObject({
  operacionId: z.uuid(),
  servicio: ServicioConBonoSchema.default("entrenoPersonal"),
  fecha: Fecha,
  franja: FranjaEntrenoSchema,
  nota: Texto.nullable().default(null),
})
export type PedirEntreno = z.infer<typeof PedirEntrenoSchema>

export const SolicitudEntrenoSchema = z.strictObject({
  id: z.uuid(),
  clienteId: z.uuid(),
  servicio: ServicioConBonoSchema,
  fecha: Fecha,
  franja: FranjaEntrenoSchema,
  nota: z.string().nullable(),
  estado: z.enum(["pendiente", "aceptada", "rechazada", "retirada"]),
  respuesta: z.string().nullable(),
  reservaId: z.uuid().nullable(),
  creadaEn: z.iso.datetime(),
  resueltaEn: z.iso.datetime().nullable(),
})
export type SolicitudEntreno = z.infer<typeof SolicitudEntrenoSchema>

/** Lo que ve el cliente: de cada bono, lo que le queda y lo usado este mes, y sus solicitudes. */
export const MisBonosSchema = z.strictObject({
  bonos: z.array(
    z.strictObject({
      servicio: ServicioConBonoSchema,
      disponibles: z.number().int().nonnegative(),
      esteMes: z.number().int().nonnegative(),
    }),
  ),
  solicitudes: z.array(SolicitudEntrenoSchema).max(20),
})
export type MisBonos = z.infer<typeof MisBonosSchema>
export type MiBono = MisBonos["bonos"][number]

export const ListadoSolicitudesEntrenoSchema = z.strictObject({
  solicitudes: z
    .array(
      SolicitudEntrenoSchema.extend({
        nombre: z.string(),
        telefono: z.string().nullable(),
        /** Del servicio que pide. */
        disponibles: z.number().int().nonnegative(),
      }),
    )
    .max(100),
  total: z.number().int().nonnegative(),
})
export type ListadoSolicitudesEntreno = z.infer<typeof ListadoSolicitudesEntrenoSchema>
export type SolicitudConCliente = ListadoSolicitudesEntreno["solicitudes"][number]

export const AceptarSolicitudEntrenoSchema = z.strictObject({
  fecha: Fecha,
  horaInicio: HuecoDisponibilidadSchema.shape.horaInicio,
  duracionMinutos: HuecoDisponibilidadSchema.shape.duracionMinutos.default(60),
})
export type AceptarSolicitudEntreno = z.infer<typeof AceptarSolicitudEntrenoSchema>

export const RechazarSolicitudEntrenoSchema = z.strictObject({
  respuesta: Texto.nullable().default(null),
})
export type RechazarSolicitudEntreno = z.infer<typeof RechazarSolicitudEntrenoSchema>

/** La cita conserva su duración, su servicio y lo que ya descontó. */
export const CambiarHorarioReservaSchema = z.strictObject({
  fecha: Fecha,
  horaInicio: HuecoDisponibilidadSchema.shape.horaInicio,
})
export type CambiarHorarioReserva = z.infer<typeof CambiarHorarioReservaSchema>
