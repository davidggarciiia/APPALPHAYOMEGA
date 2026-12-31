import { useEffect, useRef } from "react"
import { StyleSheet, View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"

import { useTema } from "../tema"
import { CURVA, useMovimientoReducido } from "./movimiento"

const Trazo = Animated.createAnimatedComponent(Path)
const LONGITUD = 24

/**
 * La marca de «hecho» se dibuja al completar algo. Lo que ya estaba completo al
 * abrir la pantalla aparece terminado: el trazo es la respuesta a una acción.
 */
export function CheckTrazado({
  hecho,
  color,
  tamano = 16,
}: {
  hecho: boolean
  color: string
  tamano?: number
}): React.JSX.Element | null {
  const reducido = useMovimientoReducido()
  const previo = useRef(hecho)
  const avance = useSharedValue(hecho ? 1 : 0)
  useEffect(() => {
    const recien = hecho && !previo.current && !reducido
    previo.current = hecho
    avance.value = recien ? withTiming(1, { duration: 260, easing: CURVA.entrada }) : Number(hecho)
    return () => cancelAnimation(avance)
  }, [hecho, reducido, avance])
  const trazo = useAnimatedProps(() => ({
    strokeDashoffset: LONGITUD * (1 - Math.min(1, avance.value / 0.8)),
  }))
  // Se pasa un poco del tamaño final y se asienta con el mismo avance.
  const pulso = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.24 * Math.sin(Math.PI * avance.value) }],
  }))
  if (!hecho) return null
  return (
    <Animated.View aria-hidden style={pulso}>
      <Svg width={tamano} height={tamano} viewBox="0 0 24 24">
        <Trazo
          d="M5 12.5l4.5 4.5L19 7.5"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
          strokeDasharray={[LONGITUD]}
          animatedProps={trazo}
        />
      </Svg>
    </Animated.View>
  )
}

/** El relleno crece desde el centro y encima se dibuja la marca. Quien la usa pone el rol. */
export function Casilla({
  hecho,
  radio = 8,
}: {
  hecho: boolean
  radio?: number
}): React.JSX.Element {
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const avance = useSharedValue(hecho ? 1 : 0)
  useEffect(() => {
    avance.value = reducido
      ? Number(hecho)
      : withTiming(Number(hecho), { duration: hecho ? 200 : 130, easing: CURVA.entrada })
    return () => cancelAnimation(avance)
  }, [hecho, reducido, avance])
  const disco = useAnimatedStyle(() => ({
    opacity: Math.min(1, avance.value * 2),
    transform: [{ scale: 0.4 + 0.6 * avance.value }],
  }))
  return (
    <View
      accessible={false}
      style={[
        s.casilla,
        { borderRadius: radio, borderColor: hecho ? tema.exito : tema.bordeFuerte },
      ]}
    >
      <Animated.View
        style={[s.relleno, { borderRadius: radio, backgroundColor: tema.exito }, disco]}
      />
      <CheckTrazado hecho={hecho} color={tema.sobreExito} />
    </View>
  )
}

const s = StyleSheet.create({
  casilla: {
    width: 28,
    height: 28,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  // Cubre también el borde para que no quede un filo de otro color.
  relleno: { position: "absolute", top: -1.5, right: -1.5, bottom: -1.5, left: -1.5 },
})
