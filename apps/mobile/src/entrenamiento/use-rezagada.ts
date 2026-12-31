import { useCallback, useState } from "react"
import { useFocusEffect } from "expo-router"
import type { ResumenSesion, SemanaPersonal } from "@alpha-omega/shared"

import { hoyAgenda, lunesDeSemana, sumarDias } from "./fechas"

export type Rezagada = { sesion: ResumenSesion; empezada: boolean }

/**
 * La sesión sin enviar de la semana pasada que más merece retomarse: la que se dejó a medias
 * o, si no hay, la última. A los siete días deja de ofrecerse, para no arrastrar atrasos.
 */
export function elegirRezagada(
  { sesiones, inicios }: SemanaPersonal,
  hoy: string,
): Rezagada | null {
  const pendientes = sesiones
    .filter(
      ({ agenda, enviadoEn }) =>
        enviadoEn === null &&
        agenda.estado === "abierta" &&
        agenda.fechaActual >= sumarDias(hoy, -7),
    )
    .map((sesion) => ({ sesion, empezada: inicios?.[sesion.agenda.id] !== undefined }))
    .sort(
      (a, b) =>
        Number(b.empezada) - Number(a.empezada) ||
        b.sesion.agenda.fechaActual.localeCompare(a.sesion.agenda.fechaActual),
    )
  return pendientes[0] ?? null
}

/** Una consulta por visita a Inicio. Si falla no se ofrece nada y la semana actual sigue igual. */
export function useRezagada(
  consultar: (lunes: string, signal?: AbortSignal) => Promise<SemanaPersonal>,
  activa: boolean,
): Rezagada | null {
  const [rezagada, setRezagada] = useState<Rezagada | null>(null)
  useFocusEffect(
    useCallback(() => {
      if (!activa) return setRezagada(null)
      const control = new AbortController()
      void consultar(sumarDias(lunesDeSemana(), -7), control.signal)
        .then((semana) => {
          if (!control.signal.aborted) setRezagada(elegirRezagada(semana, hoyAgenda()))
        })
        .catch(() => undefined)
      return () => control.abort()
    }, [consultar, activa]),
  )
  return rezagada
}
