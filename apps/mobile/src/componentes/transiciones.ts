import { useCallback, useLayoutEffect, useRef } from "react"
import type { TextStyle, ViewStyle } from "react-native"
import {
  type AnimatedStyle,
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated"

import { CURVA, DURACION, useMovimientoReducido } from "./movimiento"

/** Una entrada por montaje. Un cambio de preferencias nunca la vuelve a reproducir. */
export function useEntrada(duracion: number = DURACION.normal): SharedValue<number> {
  const reducido = useMovimientoReducido()
  const primera = useRef(true)
  const avance = useSharedValue(reducido ? 1 : 0)
  useLayoutEffect(() => {
    const animar = primera.current && !reducido
    primera.current = false
    avance.value = animar ? withTiming(1, { duration: duracion, easing: CURVA.entrada }) : 1
    return () => cancelAnimation(avance)
  }, [avance, duracion, reducido])
  return avance
}

/** «No» con la cabeza: tres vaivenes cortos sobre lo que hay que corregir. */
export function useSacudida(): { estilo: AnimatedStyle<ViewStyle>; sacudir: () => void } {
  const reducido = useMovimientoReducido()
  const x = useSharedValue(0)
  useLayoutEffect(() => () => cancelAnimation(x), [x])
  const sacudir = useCallback(() => {
    if (reducido) return
    const paso = (destino: number) => withTiming(destino, { duration: 55, easing: CURVA.suave })
    x.value = withSequence(paso(-5), paso(5), paso(-4), paso(3), paso(0))
  }, [reducido, x])
  return { sacudir, estilo: useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] })) }
}

/** El dato ya es el definitivo. Solo el texto se asienta, sin crear una segunda cifra accesible. */
export function useCambioNumerico(valor: number | null): AnimatedStyle<TextStyle> {
  const reducido = useMovimientoReducido()
  const anterior = useRef(valor)
  const instante = useRef(-Infinity)
  const impulso = useSharedValue(0)
  useLayoutEffect(() => {
    const previo = anterior.current
    anterior.current = valor
    const ahora = Date.now()
    const rapido = ahora - instante.current < 105
    if (valor !== previo) instante.current = ahora
    if (
      reducido ||
      rapido ||
      previo === null ||
      valor === null ||
      valor === previo ||
      !Number.isFinite(valor) ||
      !Number.isFinite(previo)
    ) {
      impulso.value = 0
    } else {
      impulso.value = valor > previo ? 1 : -1
      impulso.value = withTiming(0, { duration: 170, easing: CURVA.entrada })
    }
    return () => cancelAnimation(impulso)
  }, [valor, impulso, reducido])
  return useAnimatedStyle(() => {
    const distancia = reducido ? 0 : impulso.value
    return {
      opacity: 1 - 0.16 * Math.abs(distancia),
      transform: [{ translateY: 7 * distancia }, { scale: 1 + 0.04 * Math.abs(distancia) }],
    }
  })
}
