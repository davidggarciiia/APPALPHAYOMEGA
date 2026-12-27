import type { ActividadFicha, ListadoSesiones, SemanaFicha } from "@alpha-omega/shared"
import type { DatosFicha } from "./use-datos-ficha"

type Lectura = {
  semana: ListadoSesiones
  igual: boolean
  resultados: boolean
  molestias: boolean
}

function mismosResultados(datos: DatosFicha, entregas: ActividadFicha["entregas"]): boolean {
  return (
    entregas.length === datos.resultados.length &&
    entregas.every(([id, revision], n) => {
      const agenda = datos.resultados[n]?.agenda
      return agenda?.id === id && agenda.revision === revision
    })
  )
}

function mismosAvisos(datos: DatosFicha, avisos: ActividadFicha["avisos"]): boolean {
  if (datos.molestias.length !== avisos.total) return false
  let abiertos = 0
  let ultimo: string | null = null
  let atendido: string | null = null
  for (const aviso of datos.molestias) {
    if (aviso.estado === "abierta") abiertos++
    if (!ultimo || aviso.creadaEn > ultimo) ultimo = aviso.creadaEn
    if (aviso.atendidaEn && (!atendido || aviso.atendidaEn > atendido)) atendido = aviso.atendidaEn
  }
  return abiertos === avisos.abiertos && ultimo === avisos.ultimo && atendido === avisos.atendido
}

/** Comparar con lo que se mostró evita perder una entrega entre lecturas concurrentes. */
export function cambiosDeFicha(datos: DatosFicha, { actividad, ...semana }: SemanaFicha): Lectura {
  const resultados = !actividad || !mismosResultados(datos, actividad.entregas)
  const molestias = !actividad || !mismosAvisos(datos, actividad.avisos)
  const igual = !resultados && !molestias && JSON.stringify(semana) === JSON.stringify(datos.semana)
  return { semana, igual, resultados, molestias }
}
