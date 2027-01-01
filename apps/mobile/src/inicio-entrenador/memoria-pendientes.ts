import { recordado, recordar } from "../lib/recuerdos"

/**
 * Si la última vez había algo pendiente, para guardarle el sitio mientras llega la respuesta.
 * Solo se apunta sí o no: ni cuántos ni de quién.
 */
const nombre = (aviso: string): string => `pendientes.${aviso}`

/** `null` si en este dispositivo aún no se ha preguntado nunca. */
export function habiaPendientes(aviso: string): boolean | null {
  const valor = recordado(nombre(aviso))
  return valor ? valor === "1" : null
}

export function recordarPendientes(aviso: string, hay: boolean): void {
  recordar(nombre(aviso), hay ? "1" : "0")
}
