import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react"
import { PanResponder, Platform, StyleSheet, View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { CURVA, useMovimientoReducido } from "../componentes/movimiento"

type Paso = -1 | 1
export function direccionDeFoto(dx: number, dy: number, minimo = 42): Paso | null {
  if (Math.abs(dx) < minimo || Math.abs(dx) <= Math.abs(dy) * 1.35) return null
  return dx < 0 ? 1 : -1
}

// Solo hay una toma montada. El arrastre desplaza la foto actual, sin adelantar
// la petición de la siguiente y sin quitar el desplazamiento vertical de la hoja.
export function FotoDeslizable({
  anterior,
  siguiente,
  pasar,
  children,
}: {
  anterior: boolean
  siguiente: boolean
  pasar: (direccion: Paso) => void
  children: ReactNode
}): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const x = useSharedValue(0)
  const estado = useRef({ anterior, siguiente, pasar, reducido })
  useLayoutEffect(() => {
    estado.current = { anterior, siguiente, pasar, reducido }
    if (reducido || (!anterior && !siguiente)) {
      cancelAnimation(x)
      x.value = 0
    }
  }, [anterior, siguiente, pasar, reducido, x])
  useLayoutEffect(() => () => cancelAnimation(x), [x])
  const gesto = useMemo(() => {
    const posible = (paso: Paso | null) =>
      paso === 1 ? estado.current.siguiente : paso === -1 && estado.current.anterior
    const volver = () => {
      x.value = estado.current.reducido
        ? 0
        : withTiming(0, { duration: 155, easing: CURVA.entrada })
    }
    let varios = false
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        g.numberActiveTouches === 1 && posible(direccionDeFoto(g.dx, g.dy, 9)),
      onPanResponderGrant: () => {
        varios = false
        cancelAnimation(x)
      },
      onPanResponderMove: (_, g) => {
        if (g.numberActiveTouches > 1) varios = true
        if (estado.current.reducido || varios) return
        const avance = posible(direccionDeFoto(g.dx, 0, 1))
        x.value = Math.max(-54, Math.min(54, g.dx * (avance ? 0.34 : 0.07)))
      },
      onPanResponderRelease: (_, g) => {
        const paso = direccionDeFoto(g.dx, g.dy)
        volver()
        if (!varios && paso && posible(paso)) estado.current.pasar(paso)
      },
      onPanResponderTerminate: volver,
    })
  }, [x])
  const estilo = useAnimatedStyle(() => ({
    opacity: reducido ? 1 : 1 - Math.abs(x.value) * 0.003,
    transform: [{ translateX: reducido ? 0 : x.value }],
  }))
  const habilitado = anterior || siguiente
  return (
    <View style={[s.visor, habilitado && s.gesto]} {...(habilitado ? gesto.panHandlers : {})}>
      <Animated.View style={estilo}>{children}</Animated.View>
    </View>
  )
}

const s = StyleSheet.create({
  visor: { borderRadius: 12, overflow: "hidden" },
  gesto: {
    ...(Platform.OS === "web" ? { touchAction: "pan-y" as const, cursor: "pointer" as const } : {}),
  },
})
