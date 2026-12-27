import type { ReactNode } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import Animated, { useAnimatedStyle } from "react-native-reanimated"

import { useEntrada } from "./transiciones"

/** Una transición del bloque completo, nunca una animación por fila de un listado. */
export function Aparicion({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}): React.JSX.Element {
  const entrada = useEntrada()
  const estilo = useAnimatedStyle(() => ({
    opacity: 0.6 + 0.4 * entrada.value,
    transform: [{ translateY: -7 * (1 - entrada.value) }],
  }))
  return <Animated.View style={[style, estilo]}>{children}</Animated.View>
}
