import type { Bloque, PatronRutina, PlanConPatron, RutinaGuardada } from "@alpha-omega/shared"
import type { z } from "zod"

import { ErrorDeHerramienta, type ContextoIa } from "../herramienta.js"
import { encontrarEnLista, fichasDeEjercicios } from "./ejercicios-por-nombre.js"
import {
  exigirSinProblemas,
  leerSesiones,
  type PatronLeido,
  type SesionesEscritas,
} from "./pauta.js"
import { leerDia } from "./texto-entreno.js"

/** De dónde sale la semana tipo: escrita ahora, de una rutina guardada o de otro plan. */
export type Origen = {
  sesiones?: z.output<typeof SesionesEscritas> | undefined
  rutina_id?: string | undefined
  plan_id?: string | undefined
}

export type Base = PatronLeido & {
  nombre?: string
  semanas?: number
  bloque?: Bloque | null
}

export async function leerBase(contexto: ContextoIa, origen: Origen): Promise<Base> {
  const dados = [origen.sesiones, origen.rutina_id, origen.plan_id].filter((v) => v !== undefined)
  if (dados.length !== 1)
    throw new ErrorDeHerramienta(
      "Indica de dónde salen las sesiones con uno solo de estos campos: sesiones, rutina_id o plan_id.",
    )
  if (origen.sesiones) return leerSesiones(contexto, origen.sesiones)
  if (origen.rutina_id) {
    const { nombre, patron } = await contexto.pedir<RutinaGuardada>(
      "GET",
      `/entrenamiento/rutinas/${origen.rutina_id}`,
    )
    return { nombre, ...(await conNombres(contexto, patron)) }
  }
  const { nombre, semanas, bloque, patron } = await contexto.pedir<PlanConPatron>(
    "GET",
    `/entrenamiento/planes/${origen.plan_id}`,
  )
  return { nombre, semanas, bloque, ...(await conNombres(contexto, patron)) }
}

async function conNombres(contexto: ContextoIa, patron: PatronRutina): Promise<PatronLeido> {
  const fichas = await fichasDeEjercicios(
    contexto,
    patron.sesiones.flatMap((s) => s.ejercicios.map((e) => e.ejercicioId)),
  )
  // Lo publicado antes puede usar un ejercicio retirado después: la API no deja repetirlo.
  exigirSinProblemas(
    [...fichas.values()]
      .filter((f) => f.estado === "retirado")
      .map(
        (f) =>
          `«${f.nombre}» está retirado del catálogo. Envía las sesiones escritas con otro ejercicio en su lugar.`,
      ),
  )
  return { patron, nombres: new Map([...fichas].map(([id, f]) => [id, f.nombre])), avisos: [] }
}

export function cambiarDias(
  patron: PatronRutina,
  dias: readonly (string | number)[],
): PatronRutina {
  if (dias.length !== patron.sesiones.length)
    throw new ErrorDeHerramienta(
      `Hay ${patron.sesiones.length} sesiones y has dado ${dias.length} días: hace falta uno por sesión, en orden.`,
    )
  return {
    sesiones: patron.sesiones.map((sesion, i) => {
      const diaSemana = leerDia(dias[i]!)
      if (diaSemana === null) throw new ErrorDeHerramienta(`No entiendo el día «${dias[i]}».`)
      return { ...sesion, diaSemana }
    }),
  }
}

export function ponerCargas(
  { patron, nombres }: Pick<PatronLeido, "patron" | "nombres">,
  cargas: readonly { ejercicio: string; kg: number }[],
): PatronRutina {
  const lista = [...nombres].map(([id, nombre]) => ({ id, nombre }))
  const problemas: string[] = []
  const kilos = new Map<string, number>()
  for (const { ejercicio, kg } of cargas) {
    const elegido = encontrarEnLista(ejercicio, lista)
    if (elegido) kilos.set(elegido.id, kg)
    else
      problemas.push(
        `cargas: «${ejercicio}» no está (o no queda claro cuál es) entre los ejercicios de estas sesiones: ${lista.map((e) => e.nombre).join(", ")}`,
      )
  }
  const sesiones = patron.sesiones.map((sesion) => ({
    ...sesion,
    ejercicios: sesion.ejercicios.map((ejercicio) => {
      const kg = kilos.get(ejercicio.ejercicioId)
      // Las series de calentamiento de un ejercicio no llevan la carga de trabajo.
      if (kg === undefined || ejercicio.seccion === "calentamiento") return ejercicio
      if (new Set(ejercicio.series.map((s) => s.pesoKg)).size > 1)
        problemas.push(
          `cargas: «${nombres.get(ejercicio.ejercicioId)}» tiene kilos distintos en cada serie. Envía las sesiones escritas con detalle_series`,
        )
      return {
        ...ejercicio,
        calibrar: undefined,
        tipoCarga: "conCargaExterna" as const,
        series: ejercicio.series.map((serie) => ({ ...serie, pesoKg: kg })),
      }
    }),
  }))
  exigirSinProblemas(problemas)
  return { sesiones }
}

/** Al repetir un plan con menos semanas, sus fases se recortan a las que caben. */
export function ajustarFases(bloque: Bloque, semanas: number): Bloque {
  return {
    ...bloque,
    fases: bloque.fases
      .filter((fase) => fase.desde <= semanas)
      .map((fase) => ({ ...fase, hasta: Math.min(fase.hasta, semanas) })),
  }
}
