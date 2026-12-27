import { Pressable, StyleSheet, type GestureResponderEvent } from "react-native"
import { useGestoGrafica } from "./use-gesto-grafica"
import type { Coordenada, SeleccionGrafica } from "./trazado"

const punto = ({ nativeEvent: e }: GestureResponderEvent): Coordenada => ({
  x: e.locationX,
  y: e.locationY,
})

export function ZonaGrafica(props: SeleccionGrafica): React.JSX.Element {
  const gesto = useGestoGrafica(props)
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      testID="elegir-punto"
      aria-hidden
      accessibilityRole="none"
      accessibilityLabel="Elegir punto en la gráfica"
      accessible={false}
      focusable={false}
      onTouchStart={(evento) => gesto.iniciar(punto(evento))}
      onTouchMove={(evento) =>
        evento.nativeEvent.touches.length > 1 ? gesto.cancelar() : gesto.mover(punto(evento))
      }
      onTouchCancel={gesto.cancelar}
      onTouchEnd={gesto.cancelar}
      onPress={(evento) => gesto.tocar(punto(evento))}
    />
  )
}
