import { useCallback, useLayoutEffect, useRef } from "react"
import { StyleSheet, type LayoutChangeEvent, type LayoutRectangle } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

import { useTema } from "../tema"
import { CURVA, DURACION, useMovimientoReducido } from "./movimiento"

const ANCHO = 64
const GROSOR = 2

/**
 * Una sola línea para todas las pestañas, incluidas las que saltan a otra fila.
 * Mide al distribuir, nunca al pulsar. Solo interpola la traslación entre vecinas
 * de la misma fila para no atravesar el texto al girar o ampliar la letra.
 */
export function useSubrayado(actual: string | null): {
  medir: (id: string, evento: LayoutChangeEvent) => void
  estatico: boolean
  linea: React.JSX.Element | null
} {
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const medidas = useRef(new Map<string, LayoutRectangle>())
  const seleccion = useRef(actual)
  const ultima = useRef<LayoutRectangle | null>(null)
  const centro = useSharedValue(0)
  const pie = useSharedValue(0)
  const ancho = useSharedValue(0)

  const situar = useCallback(
    (caja: LayoutRectangle | undefined, animar: boolean) => {
      const previa = ultima.current
      ultima.current = caja ?? null
      if (!caja || reducido) {
        cancelAnimation(centro)
        ancho.value = 0
        return
      }
      const destino = caja.x + (caja.width - ANCHO) / 2
      const base = caja.y + caja.height
      const mismaFila = previa && Math.abs(previa.y + previa.height - base) < 1
      pie.value = base - GROSOR
      ancho.value = caja.width / ANCHO
      centro.value =
        animar && mismaFila
          ? withTiming(destino, { duration: DURACION.normal, easing: CURVA.entrada })
          : destino
    },
    [centro, pie, ancho, reducido],
  )

  const medir = useCallback(
    (id: string, evento: LayoutChangeEvent) => {
      const caja = evento.nativeEvent.layout
      const previa = medidas.current.get(id)
      if (
        previa &&
        previa.x === caja.x &&
        previa.y === caja.y &&
        previa.width === caja.width &&
        previa.height === caja.height
      )
        return
      medidas.current.set(id, caja)
      if (id === seleccion.current) situar(caja, false)
    },
    [situar],
  )

  useLayoutEffect(() => {
    const cambia = seleccion.current !== actual
    seleccion.current = actual
    situar(actual ? medidas.current.get(actual) : undefined, cambia)
    return () => cancelAnimation(centro)
  }, [actual, centro, situar])

  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateX: centro.value }, { translateY: pie.value }, { scaleX: ancho.value }],
  }))
  return {
    medir,
    estatico: reducido,
    linea:
      !reducido && actual ? (
        <Animated.View
          aria-hidden
          pointerEvents="none"
          style={[s.linea, { backgroundColor: tema.acento }, estilo]}
        />
      ) : null,
  }
}

const s = StyleSheet.create({
  linea: { position: "absolute", top: 0, left: 0, width: ANCHO, height: GROSOR },
})
