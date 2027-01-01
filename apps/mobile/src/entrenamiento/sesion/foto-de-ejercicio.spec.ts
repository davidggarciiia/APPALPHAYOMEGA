import { estampasDe } from "../../catalogo-ejercicios/estampas"
import { fotoDeEjercicio, fotosDeActividad } from "./foto-de-ejercicio"
import { imagenDeEjercicio } from "./imagenes-ejercicio"

const casos = [
  ["Press de banca con barra", "banca"],
  ["Sentadilla trasera con barra", "sentadilla"],
  ["Peso muerto convencional", "peso-muerto"],
  ["Remo con barra", "remo-barra"],
  ["Press militar", "press-militar"],
  ["  JALON  AL PECHO EN POLEA CON BARRA  ", "jalon-pecho"],
  ["Remo sentado en polea baja", "remo-polea"],
  ["Curl de bíceps con mancuernas", "curl-mancuernas"],
  ["Extensión de tríceps en polea con cuerda", "triceps-cuerda"],
  ["Elevaciones laterales con mancuernas", "elevaciones-laterales"],
  ["Dominadas", "dominadas"],
  ["Press de banca inclinado con mancuernas", "press-inclinado-mancuernas"],
  ["Remo con mancuerna a un brazo", "remo-mancuerna"],
  ["Sentadilla frontal con barra", "sentadilla-frontal"],
  ["Sentadilla búlgara con mancuernas", "bulgara"],
  ["Peso muerto rumano con barra", "rumano"],
  ["Zancadas con mancuernas", "zancadas"],
  ["Hip thrust con barra", "hip-thrust"],
  ["Sentadilla goblet con kettlebell", "goblet"],
  ["Remo al mentón con mancuernas", "remo-menton"],
  ["Press de banca con agarre cerrado con barra", "banca-cerrado"],
  ["Press inclinado con barra", "banca-inclinada"],
  ["Paseo del granjero con mancuernas", "paseo-mancuernas"],
  ["Dominadas supinas", "dominadas-supinas"],
  ["Dead-bug", "dead-bug"],
  ["Plancha sobre antebrazos", "plancha"],
  ["Plancha lateral estática", "plancha-lateral"],
  ["Curl martillo con mancuernas", "martillo"],
  ["Paseo del granjero con kettlebells", "paseo-granjero"],
  ["Bici estática", "bicicleta"],
  ["Carrera en cinta", "cinta"],
  ["Aperturas con banda elástica", "banda"],
  ["Boxeo", "boxeo"],
  ["Aperturas en máquina contractora", "contractora"],
  ["Press Svend", "svend"],
  ["Aperturas con mancuernas", "aperturas-mancuernas"],
  ["Remo en ergómetro", "ergometro"],
  ["Ondas con cuerda", "ondas"],
  ["Press de hombros sentado en máquina", "hombros-maquina"],
  ["Press Arnold con mancuernas", "arnold"],
  ["Remo al mentón con barra", "menton-barra"],
  ["Press de hombros con mancuernas", "hombros-mancuernas"],
  ["Elevación frontal con mancuerna", "frontal-mancuerna"],
  ["Elevación frontal con disco", "frontal-disco"],
  ["Press de hombros con kettlebell", "hombros-kettlebell"],
  ["Elevación lateral cruzada en polea", "lateral-polea"],
  ["Elevación lateral en máquina", "lateral-maquina"],
  ["Press militar sentado en multipower", "militar-multipower"],
  ["Pájaros en máquina contractora", "posterior-maquina"],
  ["Pájaros en polea", "posterior-polea"],
  ["Patada de glúteo en polea", "patada-polea"],
  ["Abducción de cadera en máquina", "abduccion"],
  ["Swing con kettlebell", "swing"],
  ["Bisagra de cadera con mancuernas", "bisagra"],
  ["Curl femoral tumbado en máquina", "curl-tumbado"],
  ["Curl femoral sentado en máquina", "curl-sentado"],
  ["Peso muerto con piernas rígidas en máquina", "rigidas-multipower"],
  ["Sentadilla búlgara con barra", "bulgara-barra"],
  ["Marcha con barra", "marcha-barra"],
  ["Zancadas atrás con barra", "zancada-atras"],
  ["Sentadilla goblet con mancuerna", "goblet-mancuerna"],
  ["Sentadilla con salto y mancuernas", "salto-mancuernas"],
  ["Sentadilla hack en máquina", "hack"],
  ["Marcha con kettlebell", "marcha-kettlebell"],
  ["Levantamiento de kettlebell", "levantamiento"],
  ["Extensión de cuádriceps en máquina", "extension-cuadriceps"],
  ["Prensa de piernas", "prensa"],
  ["Subidas al cajón con peso", "cajon"],
  ["Sprint en bicicleta de aire", "aire"],
  ["Elíptica en intervalos", "eliptica"],
  ["Escaladora (variante)", "escaladora-pasos"],
  ["Escaladora", "escaladora"],
  ["Caminar en cinta", "andar-cinta"],
] as const

it("permite encontrar cada foto del registro desde un nombre concreto", () => {
  expect(new Set(casos.map(([, id]) => id))).toEqual(new Set(fotosDeActividad))
})

it.each(casos)("identifica %s y tiene foto y miniatura", (nombre, id) => {
  expect(fotoDeEjercicio(nombre)).toBe(id)
  expect(imagenDeEjercicio(nombre)).toBeDefined()
  expect(imagenDeEjercicio(nombre, true)).toBeDefined()
})

it.each([
  "Press de banca con agarre cerrado en multipower",
  "Press inclinado con mancuernas alterno",
  "Press militar en máquina",
  "Peso muerto rumano con mancuernas",
  "Remo sentado en polea con cuerda",
  "Dominadas con agarre neutro",
  "Dominada supina a un brazo",
  "Sentadilla goblet con dos mancuernas",
  "Sentadilla búlgara sin peso",
  "Curl martillo con barra olímpica",
  "Jalón al pecho en polea con cuerda",
  "Plancha lateral con bajada y subida de cadera",
  "Caminata en cinta con inclinación",
  "",
])("no asigna a %s la imagen de otra variante", (nombre) => {
  expect(fotoDeEjercicio(nombre)).toBeUndefined()
  const propias = estampasDe(nombre, true)
  expect(imagenDeEjercicio(nombre, true)).toEqual(propias.length ? propias : undefined)
})
