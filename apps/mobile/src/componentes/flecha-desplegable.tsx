import { useLayoutEffect, useRef } from "react"
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  cancelAnimation,
  withTiming,
} from "react-native-reanimated"
import { useTema } from "../tema"
import { Icono } from "./iconos"
import { CURVA, useMovimientoReducido } from "./movimiento"

export function FlechaDesplegable({ abierta }: { abierta: boolean }): React.JSX.Element {
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const previa = useRef(abierta)
  const giro = useSharedValue(abierta ? -90 : 90)
  useLayoutEffect(() => {
    const destino = abierta ? -90 : 90
    giro.value =
      !reducido && previa.current !== abierta
        ? withTiming(destino, { duration: 180, easing: CURVA.entrada })
        : destino
    previa.current = abierta
    return () => cancelAnimation(giro)
  }, [abierta, reducido, giro])
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: giro.value + "deg" }] }))
  return (
    <Animated.View style={estilo} aria-hidden>
      <Icono nombre="adelante" color={tema.acento} tamano={16} />
    </Animated.View>
  )
}
