import { ZONA_AGENDA } from "@alpha-omega/shared"

// Zona y formato son constantes. Un calendario reutiliza la misma instancia para sus 31 días.
const formatoHoy = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_AGENDA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
const formatoHora = new Intl.DateTimeFormat("es-ES", {
  timeZone: ZONA_AGENDA,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})
const formatoFecha = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})
/** El día de la agenda, en Madrid, al que pertenece un instante. */
export function diaDeAgenda(instante: Date): string {
  const partes = formatoHoy.formatToParts(instante)
  const parte = (tipo: string): string => partes.find((p) => p.type === tipo)!.value
  return `${parte("year")}-${parte("month")}-${parte("day")}`
}
export function hoyAgenda(): string {
  return diaDeAgenda(new Date())
}
/** La hora de Madrid en HH:MM, para no ofrecer hoy las que ya han pasado. */
export function ahoraAgenda(): string {
  return formatoHora.format(new Date())
}
export function sumarDias(fecha: string, dias: number): string {
  const calendario = new Date(`${fecha}T00:00:00Z`)
  calendario.setUTCDate(calendario.getUTCDate() + dias)
  return calendario.toISOString().slice(0, 10)
}
export function lunesDeSemana(fecha = hoyAgenda()): string {
  return sumarDias(fecha, -((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7))
}
export function fechaLegible(fecha: string): string {
  return formatoFecha.format(new Date(`${fecha}T00:00:00Z`))
}
