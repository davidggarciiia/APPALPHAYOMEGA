import { memo, useEffect, useRef } from "react"
import { StyleSheet } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { crearEstilos } from "../tema"
import { useEntraEnTanda } from "./entradas"
import { CURVA, DURACION, useMovimientoReducido } from "./movimiento"

/** El control padre anuncia las cifras. Se anima el cambio, sin recalcular el ancho de la fila. */
export const Avance = memo(function Avance({
  actual,
  total,
  crecer = false,
}: {
  actual: number
  total: number
  /** Se llena desde cero al aparecer. Solo en tarjetas de resumen, no en cabeceras de trabajo. */
  crecer?: boolean
}) {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const entra = useEntraEnTanda() && crecer
  const primera = useRef(entra)
  const fraccion = total > 0 ? Math.min(1, Math.max(0, actual / total)) : 0
  const valor = useSharedValue(entra ? 0 : fraccion)
  useEffect(() => {
    const duration = primera.current ? DURACION.lento : DURACION.normal
    primera.current = false
    valor.value = reducido ? fraccion : withTiming(fraccion, { duration, easing: CURVA.entrada })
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
