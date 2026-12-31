import { useEffect, useRef, useState } from "react"
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from "react-native"

import { useEntraEnTanda } from "./entradas"
import { useMovimientoReducido } from "./movimiento"

const DURACION_CUENTA = 420

/**
 * Cifra que cuenta desde su punto de partida. El valor definitivo está siempre en
 * el árbol: reserva el ancho y es el único que lee un lector de pantalla.
 */
export function NumeroCuenta({
  valor,
  desde = 0,
  style,
}: {
  valor: number
  desde?: number
  style?: StyleProp<TextStyle>
}): React.JSX.Element {
  const reducido = useMovimientoReducido()
  const entra = useEntraEnTanda()
  const [visto, fijarVisto] = useState(entra ? desde : valor)
  const actual = useRef(visto)
  useEffect(() => {
    const partida = actual.current
    const mostrar = (numero: number): void => {
      actual.current = numero
      fijarVisto(numero)
    }
    if (reducido || partida === valor) {
      mostrar(valor)
      return
    }
    const inicio = Date.now()
    let marco = 0
    const avanzar = (): void => {
      const t = Math.min(1, (Date.now() - inicio) / DURACION_CUENTA)
      mostrar(t === 1 ? valor : partida + (valor - partida) * (1 - (1 - t) ** 3))
      if (t < 1) marco = requestAnimationFrame(avanzar)
    }
    marco = requestAnimationFrame(avanzar)
    return () => cancelAnimationFrame(marco)
  }, [valor, reducido])

  const texto = String(Number(valor.toPrecision(12)))
  const decimales = texto.split(".")[1]?.length ?? 0
  const contando = !reducido && visto !== valor
  return (
    <View>
      <Text style={[style, contando && s.reserva]}>{texto.replace(".", ",")}</Text>
      {contando && (
        <Text
          testID="numero-contando"
          aria-hidden
          accessible={false}
          importantForAccessibility="no"
          numberOfLines={1}
          style={[style, s.contando]}
        >
          {visto.toFixed(decimales).replace(".", ",")}
        </Text>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  reserva: { opacity: 0 },
  contando: { position: "absolute", top: 0, right: 0 },
})
