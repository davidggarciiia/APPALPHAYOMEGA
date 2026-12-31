import type { Lead } from "@alpha-omega/shared"

/**
 * El lead que se está dando de alta. Vive en memoria y a la pantalla de alta solo viaja su
 * identificador: un nombre en la dirección quedaría en el historial del navegador.
 */
let enCurso: { lead: Lead; creada: boolean } | null = null

export function empezarAlta(lead: Lead): void {
  enCurso = { lead, creada: false }
}

/** Lo que se sabe de quien se da de alta, o null si se llegó por otro camino. */
export function datosDeAlta(id: string | undefined): { nombre: string; apellidos: string } | null {
  if (!enCurso || enCurso.lead.id !== id) return null
  const [nombre = "", ...apellidos] = enCurso.lead.nombre.trim().split(/\s+/)
  return { nombre, apellidos: apellidos.join(" ") }
}

export function altaCreada(id: string | undefined): void {
  if (enCurso && enCurso.lead.id === id) enCurso.creada = true
}

/** Al volver a los leads: el que ya tiene cuenta, una sola vez. */
export function tomarAltaCreada(): Lead | null {
  if (!enCurso?.creada) return null
  const { lead } = enCurso
  enCurso = null
  return lead
}
