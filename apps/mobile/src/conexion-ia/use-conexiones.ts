import { useCallback, useRef, useState } from "react"
import { AppState } from "react-native"
import { useFocusEffect } from "expo-router"
import type { ConexionesIa } from "@alpha-omega/shared"

import { faltaDe, type Falta } from "../lib/errores"
import type { ApiConexiones } from "./api"

export type EstadoConexiones = {
  datos: ConexionesIa | null
  falta: Falta | null
  /** Se ha tirado de la pantalla para refrescar. */
  refrescando: boolean
  leer: (gesto?: boolean) => Promise<void>
  /** Si el servidor lo rechaza, la conexión sigue en la lista y la promesa falla. */
  desconectar: (id: string) => Promise<void>
}

/** Se vuelve a leer al regresar a la app: quien viene de conectar su IA la encuentra ya puesta. */
export function useConexiones(api: ApiConexiones): EstadoConexiones {
  const [datos, fijarDatos] = useState<ConexionesIa | null>(null)
  const [falta, fijarFalta] = useState<Falta | null>(null)
  const [refrescando, refrescar] = useState(false)
  const enCurso = useRef<AbortController | null>(null)

  const leer = useCallback(
    async (gesto = false): Promise<void> => {
      enCurso.current?.abort()
      const control = new AbortController()
      enCurso.current = control
      refrescar(gesto)
      fijarFalta(null)
      try {
        const nuevos = await api.leer(control.signal)
        if (!control.signal.aborted) fijarDatos(nuevos)
      } catch (causa) {
        if (control.signal.aborted) return
        const nueva = faltaDe(causa, "No hemos podido cargar tus conexiones.")
        if (!nueva.reintentable) fijarDatos(null)
        fijarFalta(nueva)
      } finally {
        if (enCurso.current === control) {
          enCurso.current = null
          refrescar(false)
        }
      }
    },
    [api],
  )

  useFocusEffect(
    useCallback(() => {
      void leer()
      const actividad = AppState.addEventListener("change", (fase) => {
        if (fase === "active") void leer()
        else if (fase === "background") enCurso.current?.abort()
      })
      return () => {
        actividad.remove()
        enCurso.current?.abort()
      }
    }, [leer]),
  )

  const desconectar = useCallback(
    async (id: string): Promise<void> => {
      await api.desconectar(id)
      // Una lectura empezada antes todavía la traería conectada.
      enCurso.current?.abort()
      fijarDatos(
        (previos) =>
          previos && { ...previos, conexiones: previos.conexiones.filter((c) => c.id !== id) },
      )
    },
    [api],
  )

  return { datos, falta, refrescando, leer, desconectar }
}
