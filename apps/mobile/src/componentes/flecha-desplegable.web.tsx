import { StyleSheet, View, type ViewStyle } from "react-native"
import { useTema } from "../tema"
import { Icono } from "./iconos"
import { useMovimientoReducido } from "./movimiento"

/** El navegador interpola solo la flecha que ha cambiado de estado. */
export function FlechaDesplegable({ abierta }: { abierta: boolean }): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const { tema } = useTema()
  return (
    <View style={[abierta ? s.arriba : s.abajo, reducido ? s.quieta : s.giro]} aria-hidden>
      <Icono nombre="adelante" color={tema.acento} tamano={16} />
    </View>
  )
}

const s = StyleSheet.create({
  arriba: { transform: [{ rotate: "-90deg" }] },
  abajo: { transform: [{ rotate: "90deg" }] },
  // Quitar la clase recupera «all» y deja en curso las transiciones ya iniciadas.
  quieta: { transitionProperty: "none", transitionDuration: "0ms" } as ViewStyle,
  giro: {
    transitionProperty: "transform",
    transitionDuration: "180ms",
    transitionTimingFunction: "cubic-bezier(.215,.61,.355,1)",
  } as ViewStyle,
})
