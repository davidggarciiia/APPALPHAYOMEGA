import { ActivityIndicator, StyleSheet, View } from "react-native"
import Svg, { Path } from "react-native-svg"
import { useMovimientoReducido } from "./movimiento"
import { Pulsable } from "./pulsable"
import { alto, crearEstilos, marca, useTema } from "../tema"

export function Actualizar({
  etiqueta,
  ocupado,
  actualizar,
  sobreFoto = false,
}: {
  etiqueta: string
  ocupado: boolean
  actualizar: () => void
  sobreFoto?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const { tema } = useTema()
  return (
    <Pulsable
      style={[s.boton, sobreFoto && s.sobreFoto]}
      accessibilityLabel={etiqueta}
      accessibilityState={{ busy: ocupado }}
      disabled={ocupado}
      onPress={actualizar}
    >
      {ocupado && !reducido ? (
        <ActivityIndicator
          accessibilityLabel={etiqueta}
          size="small"
          color={sobreFoto ? marca.luz : tema.acento}
        />
      ) : (
        <View aria-hidden>
          <Svg width={21} height={21} viewBox="0 0 24 24">
            <Path
              d="M20 5v6h-6M20 11a8 8 0 1 0-1.6 6"
              fill="none"
              stroke={
                ocupado
                  ? sobreFoto
                    ? marca.luz
                    : tema.acento
                  : sobreFoto
                    ? marca.marfil
                    : tema.texto
              }
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      )}
    </Pulsable>
  )
}
const useEstilos = crearEstilos(() =>
  StyleSheet.create({
    boton: {
      width: alto.tactil,
      minHeight: alto.tactil,
      borderRadius: 22,
      justifyContent: "center",
      alignItems: "center",
    },
    sobreFoto: { backgroundColor: "rgba(0,0,0,0.6)" },
  }),
)
