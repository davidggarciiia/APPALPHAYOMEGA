import type { PatronRutina } from "@alpha-omega/shared"

import { operacionDe } from "./ayuda-seguimiento.js"

/**
 * El mismo patrón con identificadores nuevos, derivados de para qué es y de lo que contiene. Al
 * copiar una rutina, sus series no comparten identidad con las de la original; y el mismo encargo
 * repetido da los mismos, que es como se reconoce un plan ya publicado.
 */
export function conIdsPropios(patron: PatronRutina, destino: string): PatronRutina {
  const contenido = JSON.stringify(patron, (clave, valor: unknown) =>
    clave === "id" ? undefined : valor,
  )
  const raiz = operacionDe(destino, contenido)
  return {
    sesiones: patron.sesiones.map((sesion, s) => ({
      ...sesion,
      id: operacionDe(raiz, s),
      ejercicios: sesion.ejercicios.map((ejercicio, e) => ({
        ...ejercicio,
        id: operacionDe(raiz, s, e),
        series: ejercicio.series.map((serie, n) => ({ ...serie, id: operacionDe(raiz, s, e, n) })),
      })),
    })),
  }
}
