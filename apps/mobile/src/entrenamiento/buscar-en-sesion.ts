import { normalizar } from "../lib/busqueda"

/** La posición de la guía no es una búsqueda por aproximación. Cuando hay texto
 * se conservan todas las coincidencias en el orden que indicó el entrenador. */
export function buscarEnSesion<T extends { numero: number; clave: string }>(
  filas: T[],
  texto: string,
): T[] {
  const termino = normalizar(texto).trim()
  if (!termino) return filas
  if (/^\d+$/.test(termino)) return filas.filter((f) => f.numero === Number(termino))
  const palabras = termino.split(/\s+/)
  return filas.filter((f) => palabras.every((p) => f.clave.includes(p)))
}
