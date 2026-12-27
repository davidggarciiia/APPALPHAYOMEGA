import type { ReactNode } from "react"
import Animated, { useAnimatedStyle } from "react-native-reanimated"

import { useEntrada } from "./transiciones"

/** Un solo pulso en el contenido recién elegido. La zona táctil no cambia de tamaño. */
export function ConfirmarSeleccion({ children }: { children: ReactNode }): React.JSX.Element {
  const t = useEntrada(240)
  const estilo = useAnimatedStyle(() => {
    const fase = t.value
    // Se pasa ligeramente del tamaño final y se asienta sin otro temporizador.
    const escala = fase < 0.7 ? 0.78 + fase * 0.4 : 1 + (1 - fase) * 0.2
    return { transform: [{ scale: escala }], opacity: 0.8 + 0.2 * fase }
  })
  return <Animated.View style={estilo}>{children}</Animated.View>
}
