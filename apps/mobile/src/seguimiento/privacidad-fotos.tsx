import { useCallback, useEffect, useState } from "react"
import { AppState, Platform, StyleSheet, Text, View } from "react-native"
import Svg, { Path, Circle } from "react-native-svg"
import { Icono } from "../componentes/iconos"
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
    if (AppState.currentState === "background" || AppState.currentState === "inactive")
      ocultar(true)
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
  volver,
  mostrar = "Mostrar fotos",
  ocultas,
  alternar,
}: {
  titulo: string
  volver?: () => void
  mostrar?: string
  ocultas: boolean
  alternar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={[s.fila, volver && s.galeria]}>
      {volver ? (
        <View style={s.izquierda}>
          <Pulsable accessibilityLabel="Volver a progreso" style={s.retroceder} onPress={volver}>
            <Icono nombre="atras" color={tema.texto} tamano={23} />
          </Pulsable>
          <Text style={s.tituloCorto} accessibilityRole="header">
            {titulo}
          </Text>
        </View>
      ) : (
        <Text style={s.titulo} accessibilityRole="header">
          {titulo}
        </Text>
      )}
      <Pulsable style={s.boton} onPress={alternar} accessibilityState={{ expanded: !ocultas }}>
        <OjoDePrivacidad tamano={18} tachado={!ocultas} color={tema.textoSecundario} />
        <Text style={s.accion}>{ocultas ? mostrar : "Ocultar fotos"}</Text>
      </Pulsable>
    </View>
  )
}

export function OjoDePrivacidad({
  tamano,
  tachado,
  color,
}: {
  tamano: number
  tachado: boolean
  color: string
}): React.JSX.Element {
  return (
    <View aria-hidden>
      <Svg
        width={tamano}
        height={tamano}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={tamano > 24 ? 1.45 : 1.8}
      >
        <Path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
        <Circle cx={12} cy={12} r={3} />
        {tachado && <Path d="M3 3L21 21" strokeLinecap="round" />}
      </Svg>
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
    galeria: { paddingLeft: 8, paddingRight: 18, columnGap: 6, rowGap: 4, marginBottom: 8 },
    izquierda: {
      flexDirection: "row",
      alignItems: "center",
      flexBasis: 164,
      flexGrow: 1,
      flexShrink: 1,
      gap: 2,
    },
    tituloCorto: { ...tipo.fila, fontFamily: tema.fuenteBoton, color: tema.texto, flexShrink: 1 },
    retroceder: { alignItems: "center", justifyContent: "center", borderRadius: 22 },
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
