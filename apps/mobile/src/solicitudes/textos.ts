import type {
  FranjaEntreno,
  MisBonos,
  ServicioConBono,
  SolicitudConCliente,
  SolicitudEntreno,
} from "@alpha-omega/shared"
import { fechaLegible, sumarDias } from "../entrenamiento/fechas"
import { servicioEnFrase } from "../reservas/agenda"

export const FRANJA: Record<FranjaEntreno, string> = {
  manana: "Mañana",
  mediodia: "Mediodía",
  tarde: "Tarde",
  cualquiera: "Me da igual",
}

const EN_FRASE: Record<FranjaEntreno, string> = {
  manana: "por la mañana",
  mediodia: "a mediodía",
  tarde: "por la tarde",
  cualquiera: "a cualquier hora",
}

/** Las horas que se ofrecen con un toque. Cualquier otra se escribe. */
export const HORAS: Record<FranjaEntreno, string[]> = {
  manana: ["08:00", "09:00", "10:00", "11:00", "12:00"],
  mediodia: ["13:00", "14:00", "15:00", "16:00"],
  tarde: ["17:00", "18:00", "19:00", "20:00", "21:00"],
  cualquiera: ["09:00", "10:00", "11:00", "12:00", "17:00", "18:00", "19:00", "20:00"],
}

const VARIOS: Record<ServicioConBono, string> = {
  entrenoPersonal: "entrenos personales",
  masajeDeportivo: "masajes deportivos",
}

/** «4 entrenos personales», «1 masaje deportivo». */
export const sesionesTexto = (n: number, servicio: ServicioConBono): string =>
  `${n} ${n === 1 ? servicioEnFrase(servicio) : VARIOS[servicio]}`

/** «Te quedan 4 entrenos personales y 1 masaje deportivo»; nulo si no queda nada. */
export function teQuedan({ bonos }: MisBonos): string | null {
  const con = bonos.filter((b) => b.disponibles > 0)
  if (!con.length) return null
  const verbo = con.length === 1 && con[0]!.disponibles === 1 ? "Te queda" : "Te quedan"
  return `${verbo} ${con.map((b) => sesionesTexto(b.disponibles, b.servicio)).join(" y ")}`
}

/** Lo que aún puede pedir: de cada bono, mientras no haya pedido ya todo lo que le queda. */
export const puedePedir = ({ bonos, solicitudes }: MisBonos): ServicioConBono[] =>
  bonos
    .filter(
      ({ servicio, disponibles }) =>
        disponibles >
        solicitudes.filter((s) => s.estado === "pendiente" && s.servicio === servicio).length,
    )
    .map((b) => b.servicio)

export const pedirTexto = (servicios: ServicioConBono[]): string =>
  servicios.length === 1 ? `Pedir ${servicioEnFrase(servicios[0]!)}` : "Pedir cita"

export const preferencia = ({
  fecha,
  franja,
}: Pick<SolicitudEntreno, "fecha" | "franja">): string =>
  `${fechaLegible(fecha)}, ${EN_FRASE[franja]}`

const fechaEntera = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
})

/** Lo que aún le importa al cliente: lo que espera respuesta y las negativas de esta semana. */
export function solicitudesVivas(solicitudes: SolicitudEntreno[], hoy: string): SolicitudEntreno[] {
  const desde = sumarDias(hoy, -7)
  return solicitudes.filter(
    (s) =>
      s.estado === "pendiente" ||
      (s.estado === "rechazada" && (s.resueltaEn ?? "").slice(0, 10) >= desde),
  )
}

/** Los teléfonos se guardan como los escribió cada uno; WhatsApp exige el prefijo del país. */
export function telefonoInternacional(telefono: string | null): string | null {
  const limpio = (telefono ?? "").replace(/[^\d+]/g, "").replace(/^00/, "+")
  if (/^[6789]\d{8}$/.test(limpio)) return "34" + limpio
  const numero = limpio.startsWith("+") ? limpio.slice(1) : limpio
  return /^[1-9]\d{9,14}$/.test(numero) ? numero : null
}

export function enlaceParaQuedar(solicitud: SolicitudConCliente): string | null {
  const numero = telefonoInternacional(solicitud.telefono)
  if (!numero) return null
  const nombre = solicitud.nombre.trim().split(/\s+/)[0]
  const dia = fechaEntera.format(new Date(`${solicitud.fecha}T00:00:00Z`)).replace(",", "")
  const mensaje =
    `¡Hola, ${nombre}! He visto tu solicitud de ${servicioEnFrase(solicitud.servicio)} para el ` +
    `${dia} ${EN_FRASE[solicitud.franja]}. ¿Te viene bien que lo cerremos por aquí?`
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
}
