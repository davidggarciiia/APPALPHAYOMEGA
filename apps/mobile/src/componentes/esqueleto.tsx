import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react"
import { StyleSheet, type DimensionValue, type StyleProp, type ViewStyle } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import { crearEstilos } from "../tema"
import { ANGULO, useMovimientoReducido } from "./movimiento"

/**
 * Una carga corta no llega a enseñar bloques grises: aparecer y desaparecer en un
 * parpadeo se nota más que esperar. El hueco se reserva desde el principio.
 */
const ESPERA_MS = 200

type Barrido = { fase: SharedValue<number>; entrada: SharedValue<number>; reducido: boolean }
const BarridoCompartido = createContext<Barrido | null>(null)

function useBarrido(compartido: Barrido | null = null): Barrido {
  const ajuste = useMovimientoReducido()
  const fase = useSharedValue(0)
  const entrada = useSharedValue(0)
  const reducido = compartido?.reducido ?? ajuste
  useEffect(() => {
    if (compartido) return
    cancelAnimation(fase)
    fase.value = 0
    if (!reducido)
      fase.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.linear }), -1, false)
    return () => cancelAnimation(fase)
  }, [compartido, reducido, fase])
  useEffect(() => {
    if (compartido) return
    if (reducido) {
      const reloj = setTimeout(() => {
        entrada.value = 1
      }, ESPERA_MS)
      return () => clearTimeout(reloj)
    }
    entrada.value = withDelay(ESPERA_MS, withTiming(1, { duration: 160 }))
    return () => cancelAnimation(entrada)
  }, [compartido, reducido, entrada])
  return useMemo(
    () => compartido ?? { fase, entrada, reducido },
    [compartido, fase, entrada, reducido],
  )
}

/** Agrupa el estado de carga de una pantalla en un único reloj de animación. */
export function GrupoEsqueletos({ children }: { children: ReactNode }): React.JSX.Element {
  const barrido = useBarrido()
  return <BarridoCompartido.Provider value={barrido}>{children}</BarridoCompartido.Provider>
}

export function Esqueleto({
  ancho = "100%",
  alto = 20,
  radio = 10,
  estilo,
}: {
  ancho?: DimensionValue
  alto?: number
  radio?: number
  estilo?: StyleProp<ViewStyle>
}): React.JSX.Element {
  const estilos = useEstilos()
  const { fase, entrada, reducido } = useBarrido(useContext(BarridoCompartido))
  const aparecer = useAnimatedStyle(() => ({ opacity: entrada.value }))
  const medida = useSharedValue(typeof ancho === "number" ? ancho : 0)
  const barrido = useAnimatedStyle(() => ({
    transform: [
      { translateX: medida.value * (-0.4 + 1.6 * fase.value) },
      { skewX: `-${ANGULO}deg` },
    ],
  }))
  return (
    <Animated.View
      testID="esqueleto"
      style={[estilos.base, { width: ancho, height: alto, borderRadius: radio }, estilo, aparecer]}
      onLayout={(evento) => {
        medida.value = evento.nativeEvent.layout.width
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {!reducido && <Animated.View testID="esqueleto-brillo" style={[estilos.brillo, barrido]} />}
    </Animated.View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    base: { backgroundColor: tema.esqueletoBase, overflow: "hidden" },
    brillo: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: "34%",
      backgroundColor: tema.esqueletoBrillo,
    },
  }),
)
