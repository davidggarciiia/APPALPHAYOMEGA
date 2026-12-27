const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
]
const normal = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()

/** Fechas locales del historial y de las fotos. El orden de los términos es libre. */
export function buscarPorFecha<T>(
  filas: T[],
  texto: string,
  fechaDe: (fila: T) => string,
  autorDe?: (fila: T) => string,
): T[] {
  const q = normal(texto)
  if (!q) return filas
  const partes = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/.exec(q)
  if (partes) {
    const [, d, m, a] = partes
    return filas.filter((fila) => {
      const fecha = fechaDe(fila)
      return (
        Number(fecha.slice(8)) === Number(d) &&
        Number(fecha.slice(5, 7)) === Number(m) &&
        (!a || fecha.slice(0, 4).endsWith(a))
      )
    })
  }
  if (/^\d{4}-/.test(q)) return filas.filter((fila) => fechaDe(fila).startsWith(q))
  const palabras = q.split(/\s+/)
  return filas.filter((fila) => {
    const fecha = fechaDe(fila)
    const mes = MESES[Number(fecha.slice(5, 7)) - 1]!
    const autor = autorDe ? normal(autorDe(fila)) : ""
    return palabras.every((p) =>
      /^\d+$/.test(p)
        ? Number(fecha.slice(8)) === Number(p) || (p.length >= 3 && fecha.startsWith(p))
        : mes.startsWith(p) || autor.includes(p),
    )
  })
}
