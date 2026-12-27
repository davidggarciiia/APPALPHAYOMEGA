/** Texto para filtros locales. La etiqueta original se conserva al mostrar o guardar. */
export const normalizar = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

const CONECTOR = /^(?:a|al|con|de|del|el|en|la|las|los|por|un|una)$/

/** La coincidencia acepta fragmentos y distintos órdenes. Solo se ignoran los
 * conectores al decidir cuál va primero. Nunca se descartan nombres ni IDs repetidos. */
export function buscarEjercicios<T extends { clave: string }>(indice: T[], texto: string): T[] {
  const consulta = normalizar(texto).trim().replace(/\s+/g, " ")
  if (!consulta) return indice
  const terminos = consulta.split(" ")
  const palabras = new Set(terminos)
  const exactas: T[] = [],
    directas: T[] = [],
    variantes: T[] = [],
    parciales: T[] = []
  for (const entrada of indice) {
    const { clave } = entrada
    if (!terminos.every((t) => clave.includes(t))) continue
    if (clave === consulta) {
      exactas.push(entrada)
      continue
    }
    if (terminos.length === 1) {
      variantes.push(entrada)
      continue
    }
    const partes = clave.split(/\s+/)
    if (!terminos.every((t) => partes.includes(t))) parciales.push(entrada)
    else if (partes.every((p) => palabras.has(p) || CONECTOR.test(p))) directas.push(entrada)
    else variantes.push(entrada)
  }
  return exactas.concat(directas, variantes, parciales)
}
