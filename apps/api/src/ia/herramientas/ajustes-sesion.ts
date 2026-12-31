import {
  redondearCarga,
  type EjercicioPrescrito,
  type Prescripcion,
  type SeriePrescrita,
} from "@alpha-omega/shared"
import { z } from "zod"

import { operacionDe } from "./ayuda-seguimiento.js"
import type { EjercicioElegido } from "./ejercicios-por-nombre.js"
import { dudaDeKilos, mayorPeso } from "./kilos.js"
import { cargaPorNombre, QUEDA_SIN_PESO } from "./pauta.js"
import { leerRango, numero, pautaEnTexto } from "./texto-entreno.js"

export const CambioEscrito = z.strictObject({
  ejercicio: z
    .union([z.int(), z.string()])
    .describe("Cuál cambia: su nombre en la sesión o su número (n) en ver_sesion."),
  kg: z.number().min(0).max(1000).optional().describe("Kilos nuevos para todas sus series."),
  sumar_kg: z
    .number()
    .min(-1000)
    .max(1000)
    .optional()
    .describe("En lugar de kg: cuánto subir (2.5) o bajar (-5) cada serie."),
  series: z.int().min(1).max(30).optional().describe("Número de series nuevo, de 1 a 30."),
  reps: z.union([z.int(), z.string()]).optional().describe('Repeticiones: 8 o "8-10".'),
  segundos: z
    .int()
    .min(1)
    .max(86400)
    .optional()
    .describe("En lugar de reps, si se mide por tiempo."),
  metros: z
    .int()
    .min(1)
    .max(100_000)
    .optional()
    .describe("En lugar de reps, si se mide por distancia."),
  rir: z.union([z.int(), z.string()]).optional().describe('RIR objetivo, de 0 a 5: 2 o "2-3".'),
  descanso: z.string().max(30).optional().describe('"90 s", "2 min".'),
  nota: z.string().max(300).optional().describe("Nota para el cliente. Vacía, la quita."),
  cambiar_por: z
    .string()
    .optional()
    .describe(
      "Otro ejercicio del catálogo en su lugar (nombre o id). Mantiene series y repeticiones; los kilos y las notas del anterior se quitan.",
    ),
  quitar: z.literal(true).optional().describe("Quita el ejercicio de la sesión."),
})
export type CambioEscrito = z.output<typeof CambioEscrito>
/** El cambio con el ejercicio ya localizado y, si se sustituye, el nuevo del catálogo. */
export type CambioListo = CambioEscrito & { idPrescrito: string; sustituto?: EjercicioElegido }

type Fase = Prescripcion["fase"]
const proporcion = (otra: Fase, referencia: Fase, factor: "factorCarga" | "factorSeries"): number =>
  (otra?.ajustes[factor] ?? 1) / (referencia?.ajustes[factor] ?? 1)

function conObjetivo(serie: SeriePrescrita, cambio: CambioEscrito): SeriePrescrita | string {
  const { reps, segundos, metros } = cambio
  const comun = { id: serie.id, pesoKg: serie.pesoKg }
  if ([reps, segundos, metros].filter((v) => v !== undefined).length > 1)
    return "usa solo una de reps, segundos o metros"
  if (segundos !== undefined) return { ...comun, tipoMedicion: "tiempo", segundos }
  if (metros !== undefined) return { ...comun, tipoMedicion: "distancia", metros }
  if (reps === undefined) return serie
  const leidas = leerRango(reps)
  if (!leidas) return `no entiendo las repeticiones «${reps}»`
  return {
    ...comun,
    tipoMedicion: "repeticiones",
    repeticiones: leidas.min,
    ...(leidas.max > leidas.min && { repeticionesMax: leidas.max }),
  }
}

function cambiarEjercicio(
  original: EjercicioPrescrito,
  cambio: CambioListo,
  fase: Fase,
  referencia: Fase,
): EjercicioPrescrito | string {
  let e = original
  if (cambio.sustituto) {
    e = {
      ...e,
      ejercicioId: cambio.sustituto.id,
      nombre: cambio.sustituto.nombre,
      indicaciones: null,
      nota: undefined,
      alternativas: undefined,
      subidaKg: undefined,
      calibrar: undefined,
      ...cargaPorNombre(cambio.sustituto.nombre, e.seccion ?? "principal"),
      series: e.series.map((serie) => ({ ...serie, pesoKg: null })),
    }
  }
  if (cambio.series !== undefined) {
    // En una semana de descarga se quitan series en la misma proporción que ya tenía.
    const factor = e.compuesto ? 1 : proporcion(fase, referencia, "factorSeries")
    const cantidad = Math.max(1, Math.round(cambio.series * factor))
    const ultima = e.series.at(-1)!
    e = {
      ...e,
      series: Array.from(
        { length: cantidad },
        (_, n) => e.series[n] ?? { ...ultima, id: operacionDe(e.id, "serie", n) },
      ),
    }
  }
  const series: SeriePrescrita[] = []
  for (const serie of e.series) {
    const nueva = conObjetivo(serie, cambio)
    if (typeof nueva === "string") return nueva
    series.push(nueva)
  }
  e = { ...e, series }

  if (cambio.kg !== undefined && cambio.sumar_kg !== undefined)
    return "usa kg o sumar_kg, no los dos"
  if (cambio.kg !== undefined) {
    const factor = proporcion(fase, referencia, "factorCarga")
    const pesoKg = factor === 1 ? cambio.kg : redondearCarga(cambio.kg * factor, e.subidaKg)
    e = {
      ...e,
      calibrar: undefined,
      tipoCarga: "conCargaExterna",
      series: e.series.map((serie) => ({ ...serie, pesoKg })),
    }
  }
  if (cambio.sumar_kg !== undefined) {
    const suma = cambio.sumar_kg
    if (e.series.every((s) => s.pesoKg === null))
      return "no tiene kilos fijados, así que no hay a qué sumar: usa kg"
    if (e.series.some((s) => s.pesoKg !== null && s.pesoKg + suma < 0))
      return `restar ${numero(-suma)} kg dejaría la carga por debajo de cero`
    e = {
      ...e,
      series: e.series.map((serie) => ({
        ...serie,
        pesoKg: serie.pesoKg === null ? null : Number((serie.pesoKg + suma).toFixed(3)),
      })),
    }
  }
  if (cambio.rir !== undefined) {
    const rir = leerRango(cambio.rir)
    if (!rir || rir.max > 5) return "el RIR va de 0 a 5"
    const propio = e.compuesto ? fase?.ajustes.rirCompuestos : fase?.ajustes.rirAccesorios
    // Una fase con su propio RIR lo conserva, salvo en la sesión de la que se habla.
    if (!propio || fase === referencia) e = { ...e, rir }
  }
  if (cambio.descanso !== undefined) e = { ...e, descanso: cambio.descanso }
  if (cambio.nota !== undefined) e = { ...e, nota: cambio.nota.trim() || undefined }
  return e
}

/**
 * Los cambios sobre una sesión. `referencia` es la fase de la sesión de la que habla el
 * entrenador: «60 kg» en una semana normal son 54 en la descarga al 90 %.
 */
export function aplicarCambios(
  prescripcion: Pick<Prescripcion, "ejercicios" | "fase">,
  cambios: readonly CambioListo[],
  referencia: Fase,
): { ejercicios: EjercicioPrescrito[]; hecho: string[]; problemas: string[]; avisos: string[] } {
  const hecho: string[] = []
  const problemas: string[] = []
  const avisos: string[] = []
  const ejercicios = prescripcion.ejercicios.flatMap((original) => {
    let e = original
    for (const cambio of cambios.filter((c) => c.idPrescrito === original.id)) {
      if (cambio.quitar) {
        hecho.push(`${e.nombre}: se quita`)
        return []
      }
      const nuevo = cambiarEjercicio(e, cambio, prescripcion.fase, referencia)
      if (typeof nuevo === "string") {
        problemas.push(`${e.nombre}: ${nuevo}`)
        return [e]
      }
      e = nuevo
    }
    if (JSON.stringify(e) !== JSON.stringify(original)) hecho.push(diferencia(original, e))
    avisos.push(...avisosDelCambio(original, e))
    return [e]
  })
  return { ejercicios, hecho, problemas, avisos }
}

function avisosDelCambio(antes: EjercicioPrescrito, despues: EjercicioPrescrito): string[] {
  const kg = mayorPeso(antes.series)
  if (antes.ejercicioId !== despues.ejercicioId) {
    const pierdeKilos = antes.tipoCarga !== "sinCarga" && despues.tipoCarga === "sinCarga"
    const duda = pierdeKilos ? QUEDA_SIN_PESO : dudaDeKilos(despues.series)
    return duda ? [`${despues.nombre}: ${duda}.`] : []
  }
  if (mayorPeso(despues.series) === kg) return []
  const referencia = kg
    ? { kg, margen: 0.2, texto: `los ${numero(kg)} kg que tiene pautados` }
    : undefined
  const duda = dudaDeKilos(despues.series, referencia)
  return duda ? [`${despues.nombre}: ${duda}. Confírmalo antes de seguir.`] : []
}

function diferencia(antes: EjercicioPrescrito, despues: EjercicioPrescrito): string {
  const [de, a] = [pautaEnTexto(antes), pautaEnTexto(despues)]
  if (antes.nombre !== despues.nombre) return `${antes.nombre} (${de}) → ${despues.nombre} (${a})`
  return de === a ? `${antes.nombre}: cambia la nota` : `${antes.nombre}: ${de} → ${a}`
}
