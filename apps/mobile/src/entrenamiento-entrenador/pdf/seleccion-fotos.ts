import {
  fotoDeEjercicio,
  fotosDeActividad,
  type FotoActividad,
} from "../../entrenamiento/sesion/foto-de-ejercicio"

const temas = {
  Gimnasio: ["portada"],
  Bomberos: ["bomberos-1", "bomberos-2"],
  Policía: ["policia-1", "policia-2"],
} as const

// Algunas rutinas antiguas usan descripciones genéricas de la actividad. Se
// conservan solo para las aperturas del PDF. El registro exige el nombre exacto.
const nombresAnteriores = {
  banca: /^press (?:de )?banca(?: plano)?(?: con barra)?$/,
  "remo-polea": /^remo (?:sentado )?(?:en )?polea(?: baja)?$/,
  boxeo: /^(?:k[ -]?1|boxeo|kick ?boxing)(?: |$)/,
  "andar-cinta":
    /^(?:(?:caminar|caminata|marcha|andar) (?:en )?)?cinta(?: de correr)?(?: inclinada| con inclinacion| en pendiente)?$/,
  "press-inclinado-mancuernas": /^press (?:de banca )?inclinado con mancuernas$/,
  "jalon-pecho":
    /^jalon al pecho(?: (?:en polea|con agarre (?:ancho|prono)|con barra|de anchura media))*$/,
  bulgara: /^sentadilla bulgara(?: con mancuernas)?$/,
  "remo-mancuerna":
    /^remo (?:inclinado )?(?:unilateral |a un brazo )?con mancuerna(?: (?:a un brazo|en banco))?$/,
  "paseo-granjero": /^(?:farmer(?:'s)? (?:walk|carry)|paseo del granjero)(?: con kettlebells)?$/,
  bicicleta: /^(?:bicicleta|bici) estatica$/,
  banda: /^(?:band pull[ -]?apart|pull[ -]?apart(?: con (?:goma|banda))?|apertura con banda)$/,
  plancha: /^plancha(?: frontal)?(?: (?:de|sobre|en) antebrazos)?(?: estatica)?$/,
  "plancha-lateral": /^(?:plancha lateral(?: estatica)?|side plank)$/,
  martillo: /^curl martillo(?: con mancuernas)?$/,
  rumano: /^(?:peso muerto rumano(?: con barra)?|romanian deadlift)$/,
  "triceps-cuerda": /^extension de triceps(?: en polea(?: alta)?)? con cuerda$/,
  "dead-bug": /^(?:dead[ -]?bug|bicho muerto)$/,
} as const satisfies Partial<Record<FotoActividad, RegExp>>

const anteriores = Object.keys(nombresAnteriores) as (keyof typeof nombresAnteriores)[]
const movimientosDisponibles = Array.from(new Set([...anteriores, ...fotosDeActividad]))

export type Tematica = keyof typeof temas
export type Foto = (typeof temas)[Tematica][number] | FotoActividad
export type Ilustracion = Foto | "marca"
export type Zona = { dia?: number; ejercicios?: string[] }

export function fotoDeActividad(nombre: string): Foto | undefined {
  const foto = fotoDeEjercicio(nombre)
  if (foto) return foto
  const clave = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
  return anteriores.find((id) => nombresAnteriores[id].test(clave))
}

export function portadaDe(tematica: Tematica): Foto {
  return temas[tematica][0]
}

/** Las aperturas se alternan por sesión y no dependen de la extensión de las fichas. */
export function elegirFoto(tematica: Tematica, anteriores: Ilustracion[], zona: Zona): Ilustracion {
  const tema = temas[tematica]
  if (zona.dia && tematica !== "Gimnasio") return tema[zona.dia % 2]!
  const ejercicios = new Set((zona.ejercicios ?? []).map(fotoDeActividad))
  const opciones = movimientosDisponibles.filter((id) => ejercicios.has(id) && id !== anteriores[0])
  // Las imágenes de mayor prioridad se reservan para las páginas de técnica.
  if (zona.dia) opciones.reverse()
  const nueva = opciones.find((id) => !anteriores.includes(id))
  return nueva ?? opciones[0] ?? (anteriores[0] === "portada" ? "marca" : "portada")
}
