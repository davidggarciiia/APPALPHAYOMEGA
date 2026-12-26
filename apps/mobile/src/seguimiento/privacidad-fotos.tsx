import { useCallback, useEffect, useState } from "react"
import { AppState, Platform, StyleSheet, Text, View } from "react-native"
import Svg, { Path, Circle } from "react-native-svg"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"

/** Local al recorrido. Al volver del segundo plano hace falta una acción expresa para revelar. */
export function usePrivacidadFotos(
  activo: boolean,
  inicial = false,
): { ocultas: boolean; alternar: () => void; ocultar: () => void } {
  const [ocultas, ocultar] = useState(inicial)
  useEffect(() => {
    if (!activo) return
    const estado = AppState.addEventListener("change", (s) => {
      if (s !== "active") ocultar(true)
    })
    const fuera =
      Platform.OS === "android" ? AppState.addEventListener("blur", () => ocultar(true)) : null
    return () => {
      estado.remove()
      fuera?.remove()
    }
  }, [activo])
  const cerrar = useCallback(() => ocultar(true), [])
  return { ocultas, alternar: () => ocultar((v) => !v), ocultar: cerrar }
}

export function CabeceraFotos({
  titulo,
  mostrar = "Mostrar fotos",
  ocultas,
  alternar,
}: {
  titulo: string
  mostrar?: string
  ocultas: boolean
  alternar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={s.fila}>
      <Text style={s.titulo} accessibilityRole="header">
        {titulo}
      </Text>
      <Pulsable style={s.boton} onPress={alternar} accessibilityState={{ expanded: !ocultas }}>
        <View aria-hidden>
          <Svg
            width={18}
            height={18}
            viewBox="0 0 24 24"
            fill="none"
            stroke={tema.textoSecundario}
            strokeWidth={1.8}
          >
            <Path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
            <Circle cx={12} cy={12} r={3} />
            {!ocultas && <Path d="M3 3L21 21" strokeLinecap="round" />}
          </Svg>
        </View>
        <Text style={s.accion}>{ocultas ? mostrar : "Ocultar fotos"}</Text>
      </Pulsable>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    fila: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: 12,
      marginBottom: 8,
    },
    titulo: { ...tipo.titulo, color: tema.texto },
    boton: {
      flexDirection: "row",
      gap: 7,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 22,
    },
    accion: { fontSize: 14, fontFamily: tema.fuenteSemi, color: tema.textoSecundario },
  }),
)
