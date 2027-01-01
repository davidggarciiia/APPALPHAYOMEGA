import type { EjercicioPrescrito, Prescripcion } from "@alpha-omega/shared"
import { normalizar } from "../../lib/busqueda"
import { porSecciones, tituloDeSeccion, type Seccion } from "../sesion/modelo"
import { duracionDeParte, minutosDeFinal } from "./modelo"

export type FilaDePauta = {
  grupo: Seccion["seccion"]
  titulo: string
  dato: string | null
  ejercicio: EjercicioPrescrito
  numero: number
  repetido: boolean
  clave: string
}

/** El número apunta siempre al mismo ejercicio en la guía, incluso al filtrar o al
 * repetir un movimiento en el calentamiento y en la parte principal. */
export function ordenarPauta(prescripcion: Prescripcion): FilaDePauta[] {
  const { partes, circuito } = prescripcion
  const nombres = new Set<string>()
  const repetidos = new Set<string>()
  for (const ejercicio of prescripcion.ejercicios) {
    const nombre = normalizar(ejercicio.nombre).trim()
    if (nombres.has(nombre)) repetidos.add(nombre)
    nombres.add(nombre)
  }
  const filas: FilaDePauta[] = []
  for (const { seccion, ejercicios } of porSecciones(prescripcion)) {
    const titulo = seccion === "principal" ? "Parte principal" : tituloDeSeccion(seccion, circuito)
    const minutos =
      seccion === "calentamiento"
        ? partes?.calentamiento
        : seccion === "principal"
          ? partes?.fuerza
          : seccion === "final"
            ? minutosDeFinal(partes)
            : null
    const dato =
      seccion === "circuito" && circuito
        ? circuito.vueltas === 1
          ? "1 vuelta"
          : `${circuito.vueltas} vueltas`
        : minutos
          ? duracionDeParte(minutos)
          : null
    for (const ejercicio of ejercicios) {
      const nombre = normalizar(ejercicio.nombre).trim()
      filas.push({
        grupo: seccion,
        titulo,
        dato,
        ejercicio,
        numero: filas.length + 1,
        repetido: repetidos.has(nombre),
        clave: nombre + " " + normalizar(titulo),
      })
    }
  }
  return filas
}

export { buscarEnSesion as filtrarPauta } from "../buscar-en-sesion"
