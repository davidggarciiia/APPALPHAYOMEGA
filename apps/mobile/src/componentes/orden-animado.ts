import { useState } from "react"
import type { ViewStyle } from "react-native"
import { Easing, LinearTransition } from "react-native-reanimated"
import { useTema } from "../tema"
import { DURACION, useMovimientoReducido } from "./movimiento"

const intercambio = LinearTransition.duration(DURACION.normal).easing(Easing.bezier(0.2, 0, 0.1, 1))

/** Solo la prescripción desplazada se pinta por encima de su vecina, con fondo opaco.
 * Se comparte una transición para la lista completa, incluidas las copias de un ejercicio. */
export function useOrdenAnimado(activo = true): {
  transicion: typeof intercambio | undefined
  destacar: (id: string) => void
  frente: (id: string) => ViewStyle | undefined
} {
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  const [delante, destacar] = useState<string | null>(null)
  const transicion = activo && !reducido ? intercambio : undefined
  return {
    transicion,
    destacar,
    frente: (id) =>
      transicion && delante === id ? { backgroundColor: tema.superficie, zIndex: 1 } : undefined,
  }
}
