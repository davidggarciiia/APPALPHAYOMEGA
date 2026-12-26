type Fila = { nombre: string; cantidad: string }
type Lectura =
  { estado: "vacio" } | { estado: "lista"; filas: Fila[] } | { estado: "error"; mensaje: string }

/**
 * Dos columnas copiadas desde una hoja de cálculo o una línea por alimento.
 * La cantidad es texto del profesional. Las comas pertenecen al texto.
 * Ninguna fila se añade si hay un error o se supera la capacidad.
 */
export function leerAlimentos(texto: string, plazas: number): Lectura {
  if (texto.length > 12000)
    return {
      estado: "error",
      mensaje: "La lista es demasiado larga. Pega solo las filas del plato.",
    }
  const filas: Fila[] = []
  let primera = true
  for (const [indice, linea] of texto.split(/\r\n|\n|\r/).entries()) {
    if (!linea.trim()) continue
    const celdas = linea.split(linea.includes("\t") ? "\t" : ";")
    const aviso = "Fila " + (indice + 1)
    if (celdas.length > 2)
      return {
        estado: "error",
        mensaje: aviso + " con más de dos columnas. Usa solo alimento y cantidad.",
      }
    const nombre = celdas[0]!.trim()
    const cantidad = (celdas[1] ?? "").trim()
    const cabecera = primera && /^alimento$/i.test(nombre) && /^cantidad$/i.test(cantidad)
    primera = false
    if (cabecera) continue
    if (!nombre) return { estado: "error", mensaje: aviso + " sin alimento. Escribe su nombre." }
    if (nombre.length > 80)
      return { estado: "error", mensaje: aviso + " con un nombre de más de 80 caracteres." }
    if (cantidad.length > 40)
      return { estado: "error", mensaje: aviso + " con una cantidad de más de 40 caracteres." }
    filas.push({ nombre, cantidad })
  }
  if (filas.length > plazas)
    return {
      estado: "error",
      mensaje:
        filas.length +
        (filas.length === 1 ? " alimento" : " alimentos") +
        " en la lista. " +
        (plazas === 1 ? "Queda 1 sitio." : "Quedan " + plazas + " sitios."),
    }
  return filas.length ? { estado: "lista", filas } : { estado: "vacio" }
}
