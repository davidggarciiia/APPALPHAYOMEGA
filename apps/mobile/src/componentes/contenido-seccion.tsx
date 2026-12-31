import { usePathname } from "expo-router"
import { useLayoutEffect, useRef, type ReactNode } from "react"
import type { StyleProp, ViewStyle } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { teclasOpciones } from "./teclas-opciones"
import { CURVA, useMovimientoReducido } from "./movimiento"

type Lugar = { indice: number; profundidad: number }

/** Hacia dónde se va: 1 entra desde la derecha, −1 desde la izquierda y 0 no se mueve. */
function sentidoEntre(desde: Lugar, hasta: Lugar): -1 | 0 | 1 {
  if (desde.indice >= 0 && hasta.indice >= 0)
    return desde.indice === hasta.indice ? 0 : desde.indice < hasta.indice ? 1 : -1
  if (desde.indice >= 0) return 1
  if (hasta.indice >= 0) return -1
  return desde.profundidad === hasta.profundidad
    ? 0
    : desde.profundidad < hasta.profundidad
      ? 1
      : -1
}

/**
 * La pila permanece en el mismo sitio y sin animación propia. Aquí se mueve su
 * contenido: un paso corto entre pestañas y un empuje al abrir o cerrar un detalle.
 */
export function ContenidoSeccion({
  indice,
  children,
  style,
}: {
  indice: number
  children: ReactNode
  style: StyleProp<ViewStyle>
}): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const profundidad = usePathname().split("/").length
  const anterior = useRef<Lugar>({ indice, profundidad })
  const origen = useSharedValue(0)
  const recorrido = useSharedValue(12)
  useLayoutEffect(() => {
    const desde = anterior.current
    const hasta = { indice, profundidad }
    anterior.current = hasta
    const sentido = reducido ? 0 : sentidoEntre(desde, hasta)
    if (sentido !== 0) {
      const entrePestanas = desde.indice >= 0 && indice >= 0
      recorrido.value = entrePestanas ? 12 : 36
      origen.value = sentido
      origen.value = withTiming(0, {
        duration: entrePestanas ? 190 : sentido > 0 ? 240 : 200,
        easing: CURVA.entrada,
      })
    } else origen.value = 0
    return () => cancelAnimation(origen)
  }, [indice, profundidad, origen, recorrido, reducido])
  const entrada = useAnimatedStyle(() => {
    const distancia = reducido ? 0 : origen.value
    // El empuje es más largo: necesita apagar más el contenido para que no parezca un salto.
    const apagado = recorrido.value > 12 ? 0.8 : 0.24
    return {
      opacity: 1 - apagado * Math.abs(distancia),
      transform: [{ translateX: distancia * recorrido.value }],
    }
  })
  return (
    <Animated.View {...teclasOpciones} style={[style, entrada]}>
      {children}
    </Animated.View>
  )
}
