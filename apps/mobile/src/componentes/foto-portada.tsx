import { memo, useEffect, useId } from "react"
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { CURVA, useEstadoMovimiento } from "./movimiento"

/** La foto se asienta una vez. El título y el botón permanecen quietos y activos. */
export const FotoPortada = memo(function FotoPortada({ fuente }: { fuente: ImageSourcePropType }) {
  const id = useId()
  const { listo, reducido } = useEstadoMovimiento()
  const escala = useSharedValue(1)
  useEffect(() => {
    if (!listo || reducido) {
      escala.value = 1
      return
    }
    escala.value = 1.045
    escala.value = withTiming(1, { duration: 720, easing: CURVA.entrada })
    return () => cancelAnimation(escala)
  }, [escala, listo, reducido, fuente])
  const entrada = useAnimatedStyle(() => ({ transform: [{ scale: escala.value }] }))
  return (
    <View style={s.recorte} pointerEvents="none" aria-hidden>
      <Animated.View style={[StyleSheet.absoluteFill, entrada]}>
        <Image source={fuente} style={s.foto} resizeMode="cover" accessible={false} />
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#000" stopOpacity={0.04} />
            <Stop offset="32%" stopColor="#000" stopOpacity={0.28} />
            <Stop offset="100%" stopColor="#000" stopOpacity={0.85} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  )
})
const s = StyleSheet.create({
  recorte: { ...StyleSheet.absoluteFill, overflow: "hidden" },
  foto: { width: "100%", height: "100%" },
})
