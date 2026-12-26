import type {
  Anterior,
  EjercicioPrescrito,
  ResultadoEntrenamiento,
  ValoresEjecutados,
  ValoresEjecutadosDistancia,
} from "@alpha-omega/shared"

/** D01 · Lo hecho en cualquiera de las tres unidades; los metros se publican en D01.g. */
type ValoresEnUnidad = ValoresEjecutados | ValoresEjecutadosDistancia

/** Repeticiones, segundos o metros: la cantidad en la unidad de la serie. */
function cantidad(v: ValoresEnUnidad): number {
  switch (v.tipoMedicion) {
    case "repeticiones":
      return v.repeticiones
    case "tiempo":
      return v.segundos
    case "distancia":
      return v.metros
  }
}

/**
 * Más carga; a igual carga, más cantidad, como siempre entre repeticiones y
 * segundos (40 s ganan a 6). Los metros solo se comparan con metros: 20 m no
 * superan 10 repeticiones ni 60 s, y entonces se queda la primera.
 */
export function mejorSerie<T extends ValoresEnUnidad>(a: T, b: T): T {
  const cargaA = a.pesoKg ?? 0
  const cargaB = b.pesoKg ?? 0
  if (cargaA !== cargaB) return cargaA > cargaB ? a : b
  const conMetros = a.tipoMedicion === "distancia" || b.tipoMedicion === "distancia"
  if (conMetros && a.tipoMedicion !== b.tipoMedicion) return a
  return cantidad(b) > cantidad(a) ? b : a
}

/** Los números proceden siempre de la pauta, incluso si hay huecos o se reordenó el envío. */
export function marcaAnterior(
  resultado: ResultadoEntrenamiento,
  ejercicioId: string,
  ejercicios: readonly EjercicioPrescrito[] = resultado.prescripcion.ejercicios,
): Anterior | undefined {
  const hechas = new Map(
    resultado.series.flatMap((s) => (s.hecha ? [[s.serieId, s.valores] as const] : [])),
  )
  const porNumero = new Map<number, ValoresEjecutados>()
  let mejor: ValoresEjecutados | undefined
  for (const ejercicio of ejercicios) {
    if (ejercicio.ejercicioId !== ejercicioId) continue
    let mejorDeOcurrencia: ValoresEjecutados | undefined
    for (const [indice, serie] of ejercicio.series.entries()) {
      const valores = hechas.get(serie.id)
      if (!valores) continue
      mejorDeOcurrencia = mejorDeOcurrencia ? mejorSerie(mejorDeOcurrencia, valores) : valores
      // Si el ejercicio se repite en varias secciones, conserva la mejor por número.
      const numero = indice + 1
      const anterior = porNumero.get(numero)
      porNumero.set(numero, anterior ? mejorSerie(anterior, valores) : valores)
    }
    if (mejorDeOcurrencia) mejor = mejor ? mejorSerie(mejor, mejorDeOcurrencia) : mejorDeOcurrencia
  }
  if (!mejor) return undefined
  return {
    ejercicioId,
    fecha: resultado.enviadoEn,
    valores: mejor,
    series: [...porNumero]
      .sort(([a], [b]) => a - b)
      .map(([numero, valores]) => ({ numero, valores })),
  }
}
