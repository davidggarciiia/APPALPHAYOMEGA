import { useEffect, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

import { ANGULO, CURVA, useDestello, useMovimientoReducido } from "../../componentes/movimiento"
import { crearEstilos, useTema } from "../../tema"

const SALIDA = 180

/**
 * Se asoma sobre la portada al superar la última marca y se retira sola. No recibe
 * toques ni se lee: el aviso accesible sigue junto a la serie.
 */
export function CintaRecord({ mejora }: { mejora: string | null }): React.JSX.Element | null {
  const s = useEstilos()
  const { degradadoOro } = useTema()
  const reducido = useMovimientoReducido()
  // Conserva el texto mientras sale.
  const [ultima, fijarUltima] = useState(mejora)
  const avance = useSharedValue(0)
  const { estilo: brillo, disparar } = useDestello(220)
  useEffect(() => {
    if (mejora) {
      fijarUltima(mejora)
      avance.value = reducido ? 1 : withTiming(1, { duration: 280, easing: CURVA.entrada })
      const espera = setTimeout(disparar, 220)
      return () => {
        clearTimeout(espera)
        cancelAnimation(avance)
      }
    }
    avance.value = reducido ? 0 : withTiming(0, { duration: SALIDA, easing: CURVA.salida })
    const fin = setTimeout(() => fijarUltima(null), reducido ? 0 : SALIDA)
    return () => clearTimeout(fin)
  }, [mejora, reducido, avance, disparar])
  const movimiento = useAnimatedStyle(() => ({
    opacity: Math.min(1, avance.value * 3),
    transform: [{ translateX: 200 * (1 - avance.value) }, { skewX: `-${ANGULO}deg` }],
  }))
  const texto = mejora ?? ultima
  if (!texto) return null
  return (
    <Animated.View
      testID="cinta-record"
      pointerEvents="none"
      aria-hidden
      style={[s.cinta, degradadoOro, movimiento]}
    >
      <View style={s.recta}>
        <Text style={s.rotulo} maxFontSizeMultiplier={1.2}>
          Mejor marca
        </Text>
        <Text style={s.mejora} maxFontSizeMultiplier={1.2}>
          {texto}
        </Text>
      </View>
      {!reducido && <Animated.View style={[s.brillo, brillo]} />}
    </Animated.View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    // El borde derecho queda fuera de la portada: solo se ve el corte inclinado.
    cinta: {
      position: "absolute",
      right: -18,
      top: 14,
      minHeight: 36,
      justifyContent: "center",
      paddingLeft: 18,
      paddingRight: 36,
      overflow: "hidden",
    },
    recta: {
      flexDirection: "row",
      alignItems: "center",
      gap: 9,
      transform: [{ skewX: `${ANGULO}deg` }],
    },
    rotulo: { fontFamily: tema.fuenteSemi, fontSize: 13, color: tema.sobreAcento },
    mejora: { fontFamily: tema.fuenteDeporte, fontSize: 19, color: tema.sobreAcento },
    brillo: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: 34,
      backgroundColor: "rgba(255,255,255,0.75)",
    },
  }),
)
