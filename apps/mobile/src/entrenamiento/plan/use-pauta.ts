import { useCallback, useRef, useState } from "react"
import { useFocusEffect } from "expo-router"
import { faltaDe } from "../../lib/errores"
import { almacenDispositivo } from "../almacen-dispositivo"
import type { ApiEntrenamiento } from "../api"
import {
  coincideListado,
  CopiaDelPlanSchema,
  leerPauta,
  sinAcceso,
  type CopiaDelPlan,
} from "./pauta-semanal"

type Estado = { datos: CopiaDelPlan | null; error: string; reintentable: boolean }
const inicial: Estado = { datos: null, error: "", reintentable: true }

/** El componente que lo usa se identifica por cliente y lunes. Solo se conserva la
 * descarga al consultar la guía sin salir de la misma pantalla. */
export function usePauta(
  api: ApiEntrenamiento,
  clienteId: string,
  semana: string,
  activa: boolean,
): Estado & { reintentar: () => void } {
  const [estado, mostrar] = useState<Estado>(inicial)
  const [intento, intentar] = useState(0)
  const vigente = useRef(false)
  useFocusEffect(
    useCallback(
      () => () => {
        vigente.current = false
      },
      [clienteId, semana, api],
    ),
  )
  useFocusEffect(
    useCallback(() => {
      if (!activa || vigente.current) return
      const control = new AbortController()
      const { signal } = control
      const clave = `plan-${semana}`
      mostrar((e) => (e.error ? { ...inicial, datos: e.datos } : e))
      const cargar = async () => {
        try {
          const datos = await leerPauta(api, clienteId, semana, signal)
          if (signal.aborted) return
          vigente.current = true
          mostrar({ ...inicial, datos })
          await almacenDispositivo.guardar(clienteId, clave, datos).catch(() => undefined)
        } catch (error) {
          if (signal.aborted) return
          if (sinAcceso(error)) {
            control.abort()
            mostrar({
              datos: null,
              error: faltaDe(error, "Tu plan ya no está disponible.").texto,
              reintentable: false,
            })
            return
          }
          const copia = await almacenDispositivo
            .leer(clienteId, clave, CopiaDelPlanSchema)
            .catch(() => null)
          if (signal.aborted) return
          const local = copia && coincideListado(copia.listado, clienteId, semana) ? copia : null
          mostrar((anterior) => {
            const datos = local ?? anterior.datos
            return {
              datos,
              reintentable: true,
              error: datos
                ? "Sin conexión · ves la última copia guardada de esta semana."
                : "No se pudo cargar tu plan. Revisa la conexión y vuelve a intentarlo.",
            }
          })
        }
      }
      void cargar()
      return () => control.abort()
    }, [api, clienteId, semana, intento, activa]),
  )
  return { ...estado, reintentar: () => intentar((v) => v + 1) }
}
