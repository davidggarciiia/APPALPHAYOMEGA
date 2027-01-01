import { ejerciciosNecesarios } from "../demo/entrenamiento-demo.js"
import { CATALOGO_AMPLIADO } from "./catalogo-ampliado.js"
import { CATALOGO_DATASET } from "./catalogo-dataset.js"
import { normalizarNombre } from "./catalogo-ejercicios.service.js"
import { CATALOGO_ESENCIAL } from "./catalogo-esencial.js"
import { CATALOGO_INICIAL } from "./catalogo-inicial.js"
import { sobrantes } from "./reducir-catalogo.js"

const fila = (id: string, nombre: string) => ({
  id,
  nombre,
  nombreNormalizado: normalizarNombre(nombre),
})

describe("selección del catálogo", () => {
  it("solo nombra ejercicios de la biblioteca, sin repetir", () => {
    const biblioteca = new Set(
      [...CATALOGO_INICIAL, ...CATALOGO_AMPLIADO, ...CATALOGO_DATASET].map((ficha) => ficha.nombre),
    )
    expect(CATALOGO_ESENCIAL.filter((nombre) => !biblioteca.has(nombre))).toEqual([])
    expect(new Set(CATALOGO_ESENCIAL).size).toBe(CATALOGO_ESENCIAL.length)
  })

  it("conserva los ejercicios de los planes de la demo", () => {
    const seleccion = new Set(CATALOGO_ESENCIAL.map(normalizarNombre))
    const necesarios = ejerciciosNecesarios("2027-01-01")
    expect(necesarios.filter((nombre) => !seleccion.has(normalizarNombre(nombre)))).toEqual([])
  })

  it("mantiene la elevación precisa y aparta la duplicada y el curl que requiere revisión", () => {
    const filas = [
      fila("1", "Elevación de piernas colgado"),
      fila("2", "Elevación de piernas rectas colgado"),
      fila("3", "Curl femoral tumbado con mancuerna"),
      fila("4", "Curl femoral tumbado en máquina"),
    ]
    expect(sobrantes(filas, new Set()).map((f) => f.id)).toEqual(["1", "3"])
    expect(sobrantes(filas, new Set(["1", "3"]))).toEqual([])
  })

  it("retira las variantes y respeta la selección, lo que está en uso y lo creado a mano", () => {
    const publicados = [
      fila("1", "Press de banca con barra"),
      fila("2", "Press de banca guillotina con barra"),
      fila("3", "Aperturas con mancuernas sobre fitball"),
      fila("4", "El ejercicio de mi gimnasio"),
    ]
    expect(sobrantes(publicados, new Set(["3"])).map(({ id }) => id)).toEqual(["2"])
  })
})
