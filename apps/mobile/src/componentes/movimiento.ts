import { useCallback, useEffect, useSyncExternalStore } from "react"
import { AccessibilityInfo, type ViewStyle } from "react-native"
import {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
  type AnimatedStyle,
} from "react-native-reanimated"

export const ANGULO = 20
/** Desplazamiento de entrada: las piezas caen por la diagonal del rayo del logo. */
export const RAYO = { x: 8, y: -22 }
export const DURACION = { rapido: 120, normal: 220, lento: 360 } as const
export const CURVA = {
  entrada: Easing.out(Easing.cubic),
  salida: Easing.in(Easing.cubic),
  suave: Easing.inOut(Easing.cubic),
}
export const ENTRADA = { damping: 22, stiffness: 520, mass: 0.5 }
export const SALIDA = { damping: 9, stiffness: 340, mass: 0.55 }
// Las hojas recorren toda la altura de la ventana. Llegan al borde de una sola vez
// para mantener quietas las acciones de la cabecera incluso en tabletas.
export const HOJA = { damping: 31, stiffness: 450, mass: 0.6, overshootClamping: true }
export const INDICADOR = { damping: 20, stiffness: 260, mass: 0.7 }

type EstadoMovimiento = { reducido: boolean; listo: boolean }
const PENDIENTE: EstadoMovimiento = { reducido: true, listo: false }
let estadoMovimiento = PENDIENTE
const oyentesMovimiento = new Set<() => void>()
let liberarMovimiento: (() => void) | undefined

function suscribirMovimiento(oyente: () => void): () => void {
  oyentesMovimiento.add(oyente)
  if (!liberarMovimiento) {
    let vivo = true
    let cambio = false
    const actualizar = (activo: boolean): void => {
      if (!vivo || (estadoMovimiento.listo && estadoMovimiento.reducido === activo)) return
      estadoMovimiento = { reducido: activo, listo: true }
      oyentesMovimiento.forEach((avisar) => avisar())
    }
    const suscripcion = AccessibilityInfo.addEventListener("reduceMotionChanged", (activo) => {
      cambio = true
      actualizar(activo)
    })
    AccessibilityInfo.isReduceMotionEnabled()
      // Si el sistema no responde, se conserva la presentación estática.
      .catch(() => true)
      .then((activo) => {
        if (vivo && !cambio) actualizar(activo)
      })
    liberarMovimiento = () => {
      vivo = false
      suscripcion.remove()
    }
  }
  return () => {
    oyentesMovimiento.delete(oyente)
    if (oyentesMovimiento.size === 0) {
      liberarMovimiento?.()
      liberarMovimiento = undefined
      estadoMovimiento = PENDIENTE
    }
  }
}

/** Todas las filas comparten una consulta y un oyente del ajuste del sistema. */
export function useEstadoMovimiento(): EstadoMovimiento {
  return useSyncExternalStore(
    suscribirMovimiento,
    () => estadoMovimiento,
    () => PENDIENTE,
  )
}

/** Hasta conocer el ajuste no se inicia ninguna animación decorativa. */
export function useMovimientoReducido(): boolean {
  return useEstadoMovimiento().reducido
}

// Compartido por filas, progreso y botones: el último evento apaga el anterior.
let destelloActivo: (() => void) | undefined

export function useDestello(ancho: number | SharedValue<number>): {
  estilo: AnimatedStyle<ViewStyle>
  disparar: () => void
} {
  const reducido = useMovimientoReducido()
  const d = useSharedValue(1)
  const apagar = useCallback(() => {
    cancelAnimation(d)
    d.value = 1
  }, [d])
  useEffect(() => {
    if (reducido) apagar()
    return () => {
      apagar()
      if (destelloActivo === apagar) destelloActivo = undefined
    }
  }, [reducido, apagar])
  const disparar = useCallback(() => {
    if (reducido) return
    destelloActivo?.()
    destelloActivo = apagar
    d.value = 0
    d.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.quad) })
  }, [reducido, apagar, d])
  const estilo = useAnimatedStyle(() => ({
    opacity: reducido ? 0 : 0.75 * (1 - d.value) ** 2,
    transform: [
      { translateX: -44 + d.value * ((typeof ancho === "number" ? ancho : ancho.value) + 88) },
      { skewX: `-${ANGULO}deg` },
    ],
  }))
  return { estilo, disparar }
}
