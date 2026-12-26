import { useEffect } from "react"
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { CURVA, DURACION, useMovimientoReducido } from "./movimiento"
import { StyleSheet, Text, View } from "react-native"
import Svg, { Circle, Path } from "react-native-svg"
import { crearEstilos, useTema } from "../tema"

const Arco = Animated.createAnimatedComponent(Circle)
const longitud = 2 * Math.PI * 36

export function Anillo({
  hechas,
  total,
  unidad,
  etiqueta,
}: {
  hechas: number
  total: number
  unidad: string
  etiqueta: string
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const fraccion = Math.max(0, Math.min(1, hechas / Math.max(1, total)))
  const avance = useSharedValue(fraccion)
  useEffect(() => {
    avance.value = reducido
      ? fraccion
      : withTiming(fraccion, { duration: DURACION.lento, easing: CURVA.entrada })
    return () => cancelAnimation(avance)
  }, [avance, fraccion, reducido])
  const arco = useAnimatedProps(() => ({
    strokeDashoffset: longitud * (1 - avance.value),
    opacity: avance.value > 0 ? 1 : 0,
  }))
  return (
    <View style={s.anillo} accessible accessibilityLabel={etiqueta}>
      <View style={StyleSheet.absoluteFill} aria-hidden>
        <Svg width={84} height={84} viewBox="0 0 84 84" fill="none">
          <Circle cx={42} cy={42} r={41} stroke={tema.acento} strokeOpacity={0.5} />
          <Circle cx={42} cy={42} r={36} strokeWidth={4} stroke={tema.borde} strokeOpacity={0.85} />
          <Arco
            animatedProps={arco}
            cx={42}
            cy={42}
            r={36}
            strokeWidth={4}
            stroke={tema.acento}
            strokeLinecap="round"
            strokeDasharray={[longitud, longitud]}
            transform="rotate(-90 42 42)"
          />
          <Path
            d="M58 0 49 10h5l-4 9 10-12h-5Z"
            fill={tema.acento}
            stroke={tema.cabecera}
            strokeWidth={0.65}
          />
        </Svg>
      </View>
      <Text style={s.cuenta} maxFontSizeMultiplier={1.15}>
        {hechas}/{total}
      </Text>
      <Text style={s.semana} maxFontSizeMultiplier={1.15}>
        {unidad}
      </Text>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    anillo: {
      backgroundColor: tema.cabecera + "BF",
      borderRadius: 42,
      width: 84,
      height: 84,
      alignItems: "center",
      justifyContent: "center",
      gap: 1,
    },
    cuenta: {
      fontFamily: tema.fuenteDeporte,
      fontSize: 23,
      letterSpacing: -0.75,
      lineHeight: 26,
      color: tema.texto,
    },
    semana: { fontFamily: tema.fuenteSemi, fontSize: 11, color: tema.textoTenue },
  }),
)
