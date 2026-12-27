import { useLayoutEffect, useRef, type ReactNode } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { teclasOpciones } from "./teclas-opciones"
import { CURVA, useMovimientoReducido } from "./movimiento"

/** La pila permanece en el mismo sitio. Solo un cambio entre pestañas mueve su contenido. */
export function ContenidoSeccion({
  indice,
  children,
  style,
}: {
  indice: number
  children: ReactNode
  style: StyleProp<ViewStyle>
}): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const anterior = useRef(indice)
  const origen = useSharedValue(0)
  useLayoutEffect(() => {
    const desde = anterior.current
    anterior.current = indice
    const mover = !reducido && desde >= 0 && indice >= 0 && desde !== indice
    if (mover) {
      origen.value = desde < indice ? 1 : -1
      origen.value = withTiming(0, { duration: 190, easing: CURVA.entrada })
    } else origen.value = 0
    return () => cancelAnimation(origen)
  }, [indice, origen, reducido])
  const entrada = useAnimatedStyle(() => {
    const distancia = reducido ? 0 : origen.value
    return { opacity: 1 - 0.24 * Math.abs(distancia), transform: [{ translateX: distancia * 12 }] }
  })
  return (
    <Animated.View {...teclasOpciones} style={[style, entrada]}>
      {children}
    </Animated.View>
  )
}
