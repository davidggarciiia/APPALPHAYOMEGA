import { useEffect, useState, type ReactNode } from "react"
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"
import { DURACION, useMovimientoReducido } from "./movimiento"

/** Una entrada por montaje. Reducir el movimiento la interrumpe definitivamente. */
export function Aparicion({
  children,
  style,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const [activa, detener] = useState(!reducido)
  if (reducido && activa) detener(false)
  // Si se quedara puesta, el navegador la repetiría al volver a mostrar una pantalla oculta.
  useEffect(() => {
    const id = setTimeout(() => detener(false), DURACION.normal + 100)
    return () => clearTimeout(id)
  }, [])
  return <View style={[style, activa && !reducido && s.entrada]}>{children}</View>
}

const s = StyleSheet.create({
  entrada: {
    animationDuration: DURACION.normal + "ms",
    animationTimingFunction: "cubic-bezier(.215,.61,.355,1)",
    animationKeyframes: [
      {
        "0%": { opacity: 0.6, transform: "translateY(-7px)" },
        "100%": { opacity: 1, transform: "translateY(0px)" },
      },
    ],
  } as ViewStyle,
})
