import { memo, useEffect } from "react"
import { StyleSheet } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { crearEstilos } from "../tema"
import { CURVA, DURACION, useMovimientoReducido } from "./movimiento"

/** El control padre anuncia las cifras. Solo se anima el cambio, sin recalcular el ancho de la fila. */
export const Avance = memo(function Avance({ actual, total }: { actual: number; total: number }) {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const fraccion = total > 0 ? Math.min(1, Math.max(0, actual / total)) : 0
  const valor = useSharedValue(fraccion)
  useEffect(() => {
    valor.value = reducido
      ? fraccion
      : withTiming(fraccion, { duration: DURACION.normal, easing: CURVA.entrada })
    return () => cancelAnimation(valor)
  }, [fraccion, reducido, valor])
  const estilo = useAnimatedStyle(() => ({ transform: [{ scaleX: valor.value }] }))
  return <Animated.View aria-hidden pointerEvents="none" style={[s.relleno, estilo]} />
})
const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    relleno: {
      ...StyleSheet.absoluteFill,
      backgroundColor: tema.acento,
      borderRadius: 2,
      transformOrigin: "0% 50%",
    },
  }),
)
