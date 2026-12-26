const temas = {
  Gimnasio: ["portada"],
  Bomberos: ["bomberos-1", "bomberos-2"],
  Policía: ["policia-1", "policia-2"],
} as const

// Cada nombre se compara por separado. Una variante distinta de material o
// postura no se ilustra con el movimiento de otro ejercicio.
const movimientos = {
  banca: /^press (?:de )?banca(?: plano)?(?: con barra)?$/,
  remo: /^remo (?:sentado )?(?:en )?polea(?: baja)?$/,
  boxing: /^(?:k[ -]?1|boxeo|kick ?boxing)(?: |$)/,
  tread:
    /^(?:(?:caminar|caminata|marcha|andar) (?:en )?)?cinta(?: de correr)?(?: inclinada| con inclinacion| en pendiente)?$/,
  "sesion-1": /^press (?:de banca )?inclinado con mancuernas$/,
  "sesion-2":
    /^jalon al pecho(?: (?:en polea|con agarre (?:ancho|prono)|con barra|de anchura media))*$/,
  "sesion-3": /^sentadilla bulgara(?: con mancuernas)?$/,
  "sesion-4":
    /^remo (?:inclinado )?(?:unilateral |a un brazo )?con mancuerna(?: (?:a un brazo|en banco))?$/,
  "sesion-5": /^(?:farmer(?:'s)? (?:walk|carry)|paseo del granjero)(?: con kettlebells)?$/,
  bike: /^(?:bicicleta|bici) estatica$/,
  band: /^(?:band pull[ -]?apart|pull[ -]?apart(?: con (?:goma|banda))?|apertura con banda)$/,
  plank: /^plancha(?: frontal)?(?: (?:de|sobre|en) antebrazos)?(?: estatica)?$/,
  side: /^(?:plancha lateral(?: estatica)?|side plank)$/,
  curl: /^curl martillo(?: con mancuernas)?$/,
  deadlift: /^(?:peso muerto rumano(?: con barra)?|romanian deadlift)$/,
  triceps: /^extension de triceps(?: en polea(?: alta)?)? con cuerda$/,
  bug: /^(?:dead[ -]?bug|bicho muerto)$/,
}

const movimientosDisponibles = Object.keys(movimientos) as (keyof typeof movimientos)[]

export type Tematica = keyof typeof temas
export type Foto = (typeof temas)[Tematica][number] | keyof typeof movimientos
export type Ilustracion = Foto | "marca"
export type Zona = { dia?: number; ejercicios?: string[] }

export function fotoDeActividad(nombre: string): Foto | undefined {
  const clave = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
  return movimientosDisponibles.find((id) => movimientos[id].test(clave))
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
