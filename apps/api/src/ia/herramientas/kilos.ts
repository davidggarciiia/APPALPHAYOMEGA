import type { EjercicioEnRutina, ProgresionFuerza, SeriePrescrita } from "@alpha-omega/shared"

import type { ContextoIa } from "../herramienta.js"
import { numero } from "./texto-entreno.js"

export type Punto = ProgresionFuerza["ejercicios"][number]["puntos"][number]
type ConPeso = readonly Pick<SeriePrescrita, "pesoKg">[]

/** La API admite hasta 1000 kg: lo que no es creíble se avisa, porque le llegaría al cliente. */
const MAXIMO_CREIBLE = 300
/** De 8 a 10 kg hay un 25 % y es una subida normal: los saltos pequeños no avisan. */
const SALTO_MINIMO = 5

export const marca = (p: Punto): string =>
  `${numero(p.pesoKg)} kg × ${p.repeticiones} (${p.fecha}; 1RM estimado ${numero(p.estimado)} kg)`

export const mayorPeso = (series: ConPeso): number | null => {
  const pesos = series.flatMap(({ pesoKg }) => pesoKg ?? [])
  return pesos.length > 0 ? Math.max(...pesos) : null
}

/** Por qué unos kilos no son creíbles frente a los de antes o, si no se saben, en general. */
export function dudaDeKilos(
  series: ConPeso,
  antes?: { kg: number; margen: number; texto: string },
): string | null {
  const kg = mayorPeso(series)
  if (kg === null) return null
  if (!antes) return kg > MAXIMO_CREIBLE ? `${numero(kg)} kg no parece posible` : null
  if (Math.abs(kg - antes.kg) <= Math.max(antes.kg * antes.margen, SALTO_MINIMO)) return null
  return `${numero(kg)} kg es mucho ${kg > antes.kg ? "más" : "menos"} que ${antes.texto}`
}

/** La más pesada de las últimas sesiones: la última sola podría ser de un día ligero. */
const RECIENTES = 4

/** Con qué trabaja ahora el cliente en cada ejercicio. */
export async function leerMarcas(
  contexto: ContextoIa,
  clienteId: string,
): Promise<Map<string, Punto>> {
  const { ejercicios } = await contexto.pedir<ProgresionFuerza>(
    "GET",
    `/entrenamiento/clientes/${clienteId}/fuerza`,
  )
  return new Map(
    ejercicios
      .filter((e) => e.puntos.length > 0)
      .map((e) => [
        e.ejercicioId,
        e.puntos.slice(-RECIENTES).reduce((mejor, p) => (p.pesoKg >= mejor.pesoKg ? p : mejor)),
      ]),
  )
}

/** Uno por ejercicio, con su serie más pesada: un día ligero no es una errata. */
export function avisosDeKilos(
  ejercicios: readonly Pick<EjercicioEnRutina, "ejercicioId" | "series">[],
  nombres: ReadonlyMap<string, string>,
  marcas: ReadonlyMap<string, Punto> = new Map(),
): string[] {
  return [...new Set(ejercicios.map((e) => e.ejercicioId))].flatMap((id) => {
    const series = ejercicios.filter((e) => e.ejercicioId === id).flatMap((e) => e.series)
    const reciente = marcas.get(id)
    const duda = dudaDeKilos(
      series,
      reciente && {
        kg: reciente.pesoKg,
        margen: 0.25,
        texto: `su mejor marca reciente, ${marca(reciente)}`,
      },
    )
    return duda ? [`${nombres.get(id)}: ${duda}. Confírmalo antes de seguir.`] : []
  })
}
