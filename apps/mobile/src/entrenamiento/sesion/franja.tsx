import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from "react"
import type { HostInstance, StyleProp, ViewStyle } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type AnimatedStyle,
} from "react-native-reanimated"

import { CURVA, DURACION, useMovimientoReducido } from "../../componentes/movimiento"
import { useEntrada } from "../../componentes/transiciones"

const ALTO_HABITUAL = 68
const Empuje = createContext<((delta: number) => void) | null>(null)
export const EmpujeDeFranja = Empuje.Provider

/**
 * La franja ocupa su hueco de una vez y lo que hay debajo se desliza hasta su nuevo
 * sitio. Así el descanso empieza o acaba sin animar medidas ni dar un salto.
 */
export function useEmpujeDeFranja(): {
  empujar: (delta: number) => void
  estilo: AnimatedStyle<ViewStyle>
} {
  const reducido = useMovimientoReducido()
  const quieto = useRef(reducido)
  quieto.current = reducido
  const y = useSharedValue(0)
  const suma = useRef(0)
  const empujar = useCallback(
    (delta: number) => {
      if (quieto.current) return
      // Al cambiar una franja por otra se restan: el contenido no se ha movido.
      queueMicrotask(() => {
        suma.current = 0
      })
      suma.current += delta
      y.value = suma.current
      y.value = withTiming(0, { duration: DURACION.normal, easing: CURVA.entrada })
    },
    [y],
  )
  useLayoutEffect(() => {
    if (reducido) y.value = 0
    return () => cancelAnimation(y)
  }, [reducido, y])
  return { empujar, estilo: useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] })) }
}

export function Franja({
  children,
  style,
  margen,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Separación vertical que también ocupa hueco y la medida no incluye. */
  margen: number
}): React.JSX.Element {
  const empujar = useContext(Empuje)
  const vista = useRef<HostInstance>(null)
  useLayoutEffect(() => {
    if (!empujar) return
    const alto = margen + (vista.current?.getBoundingClientRect?.().height || ALTO_HABITUAL)
    empujar(-alto)
    return () => empujar(alto)
  }, [empujar, margen])
  const entrada = useEntrada()
  const estilo = useAnimatedStyle(() => ({
    opacity: entrada.value,
    transform: [{ translateY: -14 * (1 - entrada.value) }],
  }))
  return (
    <Animated.View ref={vista} style={[style, estilo]}>
      {children}
    </Animated.View>
  )
}
