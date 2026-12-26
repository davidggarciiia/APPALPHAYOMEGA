import { fotoDeEjercicio } from "../entrenamiento/sesion/foto-de-ejercicio"
import { fotoDeMaterial } from "./fotos-material"

describe("Fotografías de material", () => {
  it.each([
    "Press de banca inclinado multipower con agarre cerrado",
    "Flexiones en suspensión",
    "Press a una mano con kettlebell",
    "Remo al pecho con banda",
    "Extensiones en máquina",
    "Curl con barra EZ",
    "Sentadilla con barra baja",
    "Extensión de rodillas sobre banco",
    "Elevación con disco",
    "Giro con fitball",
    "Extensión en polea",
    "Remo con mancuernas con pausa",
  ])("reconoce el material sin asignar a %s la ejecución de otra variante", (nombre) => {
    expect(fotoDeMaterial(nombre)).toBeDefined()
    expect(fotoDeMaterial(nombre, true)).toBeDefined()
    expect(fotoDeEjercicio(nombre)).toBeUndefined()
  })

  it.each([
    "Jalón sin polea",
    "Fondos en anillas",
    "Fondos en barra recta",
    "Muscle-up en barra vertical",
    "Remo con barra T",
    "Peso muerto con barra hexagonal",
    "Fondos en barras paralelas",
    "Slam con balón medicinal",
    "Saltos de rana",
    "Dominadas con barra",
    "Un nombre nuevo",
  ])("evita imágenes equívocas en %s", (nombre) => {
    expect(fotoDeMaterial(nombre)).toBeUndefined()
    expect(fotoDeMaterial(nombre, true)).toBeUndefined()
  })
})
