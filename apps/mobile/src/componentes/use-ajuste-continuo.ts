import { useCallback, useLayoutEffect, useRef } from "react"
import { AppState, Platform } from "react-native"

type Direccion = -1 | 1
type Gesto = {
  direccion: Direccion
  pasos: number
  cancelado: boolean
  liberar?: () => void
  turno?: ReturnType<typeof setTimeout>
}

function detener(gesto: Gesto): void {
  if (gesto.turno !== undefined) clearTimeout(gesto.turno)
  gesto.liberar?.()
  gesto.liberar = undefined
  gesto.turno = undefined
}

/**
 * Un toque suma un paso. Mantener suma desde los 400 ms y no añade nada al soltar.
 * El paso recibe su ordinal para dosificar la respuesta háptica. Devuelve falso
 * cuando llega al límite. Los oyentes solo viven mientras dura la pulsación.
 */
export function useAjusteContinuo(
  clave: string,
  habilitado: boolean,
  ajustar: (direccion: Direccion, paso: number) => boolean,
  ritmo: "barra" | "guia" = "barra",
): {
  cancelar: () => void
  eventos: (direccion: Direccion) => {
    onPressIn: () => void
    onPressOut: () => void
    onPress: () => void
    onBlur: () => void
    onTouchCancel: () => void
  }
} {
  const activo = useRef<Gesto | null>(null)
  const accion = useRef(ajustar)
  useLayoutEffect(() => {
    accion.current = ajustar
  }, [ajustar])

  const cancelar = useCallback(() => {
    const gesto = activo.current
    if (!gesto) return
    gesto.cancelado = true
    detener(gesto)
  }, [])
  useLayoutEffect(() => cancelar, [clave, habilitado, cancelar])

  const iniciar = (direccion: Direccion): void => {
    cancelar()
    if (!habilitado) return
    const gesto: Gesto = { direccion, pasos: 0, cancelado: false }
    activo.current = gesto
    const actividad = AppState.addEventListener("change", (estado) => {
      if (estado !== "active") cancelar()
    })
    const foco = Platform.OS === "android" ? AppState.addEventListener("blur", cancelar) : null
    gesto.liberar = () => {
      actividad.remove()
      foco?.remove()
    }
    const repetir = () => {
      if (gesto !== activo.current || gesto.cancelado) return
      gesto.pasos++
      const continuar = accion.current(direccion, gesto.pasos)
      if (!continuar || gesto.cancelado || gesto !== activo.current) {
        detener(gesto)
        return
      }
      const intervalo = ritmo === "guia" ? (gesto.pasos < 6 ? 150 : 100) : gesto.pasos < 8 ? 90 : 60
      gesto.turno = setTimeout(repetir, intervalo)
    }
    gesto.turno = setTimeout(repetir, 400)
  }
  const eventos = (direccion: Direccion) => ({
    onPressIn: () => iniciar(direccion),
    onPressOut: () => {
      const gesto = activo.current
      if (gesto?.direccion === direccion) detener(gesto)
    },
    onPress: () => {
      const gesto = activo.current
      if (gesto && gesto.direccion !== direccion) return
      if (gesto) detener(gesto)
      activo.current = null
      if (habilitado && !gesto?.cancelado && !gesto?.pasos) accion.current(direccion, 1)
    },
    onBlur: cancelar,
    onTouchCancel: cancelar,
  })
  return { cancelar, eventos }
}
