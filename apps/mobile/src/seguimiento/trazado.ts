export type Coordenada = { x: number; y: number }

export function masCercano(linea: readonly Coordenada[], x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1
  let elegido = -1,
    menorX = Infinity,
    menorY = Infinity
  for (let i = 0; i < linea.length; i++) {
    const punto = linea[i]!
    const dx = Math.abs(punto.x - x),
      dy = Math.abs(punto.y - y)
    // Si hay varias tomas en el mismo día se elige por altura. Nunca se cambia
    // de fecha porque un pico más lejano esté a la altura del dedo.
    if (dx < menorX || (dx === menorX && dy < menorY)) {
      menorX = dx
      menorY = dy
      elegido = i
    }
  }
  return elegido
}

/** La línea completa sigue disponible para navegar por todos los registros.
 * En el SVG se conservan entrada, extremos y salida de cada columna de píxeles
 * en el mismo orden. El tamaño del trazo no crece con los años registrados.
 */
export function puntosDeTrazo(linea: Coordenada[], ancho: number): Coordenada[] {
  if (ancho <= 0) return []
  if (linea.length <= ancho * 3) return linea
  const visibles: Coordenada[] = []
  for (let i = 0; i < linea.length;) {
    const primero = i
    let bajo = i,
      alto = i
    const columna = Math.floor(linea[i]!.x)
    i++
    while (i < linea.length && Math.floor(linea[i]!.x) === columna) {
      if (linea[i]!.y < linea[bajo]!.y) bajo = i
      if (linea[i]!.y > linea[alto]!.y) alto = i
      i++
    }
    const final = i - 1
    visibles.push(linea[primero]!)
    const a = Math.min(bajo, alto),
      b = Math.max(bajo, alto)
    if (a > primero && a < final) visibles.push(linea[a]!)
    if (b > a && b > primero && b < final) visibles.push(linea[b]!)
    if (final > primero) visibles.push(linea[final]!)
  }
  return visibles
}

const centesimas = (n: number) => Math.round(n * 100) / 100
export function crearTrazo(
  linea: Coordenada[],
  ancho: number,
): { trazo: string; longitud: number } {
  const visibles = puntosDeTrazo(linea, ancho)
  let longitud = 0
  const trazo = visibles
    .map((p, i) => {
      const anterior = visibles[i - 1]
      if (anterior) longitud += Math.hypot(p.x - anterior.x, p.y - anterior.y)
      return (i === 0 ? "M" : "L") + centesimas(p.x) + " " + centesimas(p.y)
    })
    .join(" ")
  return { trazo, longitud }
}

export type SeleccionGrafica = {
  linea: Coordenada[]
  seleccion: { indice: number; elegir: (indice: number) => void }
}
