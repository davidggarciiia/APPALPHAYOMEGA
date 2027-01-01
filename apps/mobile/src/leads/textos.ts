import type { EstadoLead, InteresLead, Lead, NivelLead } from "@alpha-omega/shared"

export const INTERES: Record<InteresLead, string> = {
  prueba: "Clase de prueba",
  personal: "Entrenamiento personal",
  boxeo: "Boxeo y kickboxing",
  preparacion: "Preparación física",
  readaptacion: "Readaptación",
  masaje: "Masaje deportivo",
  mayores: "Mayores",
  nutricion: "Nutrición",
}

export const NIVEL: Record<NivelLead, string> = {
  principiante: "Principiante",
  intermedio: "Intermedio",
  avanzado: "Avanzado",
}

export const PESTANA: Record<EstadoLead, string> = {
  nuevo: "Nuevos",
  contactado: "Contactados",
  cliente: "Clientes",
  descartado: "Descartados",
}

/** Las etiquetas que ponen los enlaces de campaña, con el nombre que conoce el entrenador. */
const ORIGEN: Partial<Record<string, string>> = {
  ig: "Instagram",
  instagram: "Instagram",
  fb: "Facebook",
  facebook: "Facebook",
  tiktok: "TikTok",
}
export const nombreDeOrigen = (origen: string): string => ORIGEN[origen.toLowerCase()] ?? origen

const EN_SALUDO: Record<InteresLead, string> = {
  prueba: "la clase de prueba",
  personal: "el entrenamiento personal",
  boxeo: "el boxeo y el kickboxing",
  preparacion: "la preparación física",
  readaptacion: "la readaptación",
  masaje: "el masaje deportivo",
  mayores: "el entrenamiento para mayores",
  nutricion: "la nutrición",
}

export function primerNombre({ nombre }: Pick<Lead, "nombre">): string {
  const primero = nombre.trim().split(/\s+/)[0] ?? ""
  return primero.charAt(0).toLocaleUpperCase("es") + primero.slice(1)
}

export function saludo(lead: Pick<Lead, "nombre" | "intereses">): string {
  const intereses = lead.intereses.map((interes) => EN_SALUDO[interes])
  const ultimo = intereses.pop()
  const interes = intereses.length ? `${intereses.join(", ")} y ${ultimo}` : ultimo
  const mensaje = [
    `¡Hola, ${primerNombre(lead)}! Gracias por escribirnos.`,
    ...(interes ? [`Hemos visto que tienes interés en ${interes}.`] : []),
    lead.intereses.includes("prueba")
      ? "¿Qué día te viene bien pasarte?"
      : "¿Cuándo te viene bien que hablemos y te contamos cómo trabajamos?",
  ].join(" ")
  return `${mensaje}\n\nAlpha & Omega Training`
}

export const enlaceWhatsApp = (lead: Pick<Lead, "nombre" | "intereses" | "telefono">): string =>
  `https://wa.me/${lead.telefono.replace(/^\+/, "")}?text=${encodeURIComponent(saludo(lead))}`

export const telefonoLegible = (telefono: string): string =>
  telefono.replace(/^\+34(\d{3})(\d{3})(\d{3})$/, "+34 $1 $2 $3")
