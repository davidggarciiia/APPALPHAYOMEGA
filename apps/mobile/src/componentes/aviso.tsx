type PropiedadesAviso = {
  mensaje: string
  tipo?: "error" | "conexion"
  alReintentar?: () => void
  reintentando?: boolean
  alCerrar?: () => void
}

export function Aviso({
  mensaje,
  tipo: variante = "conexion",
  alReintentar,
  reintentando = false,
  alCerrar,
}: PropiedadesAviso): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const error = variante === "error"
  const accion = reintentando ? "Actualizando…" : "Reintentar"
  return (
    <View style={[s.aviso, error ? s.error : s.conexion]}>
      <Text
        accessibilityRole="alert"
        accessibilityLiveRegion={error ? "assertive" : "polite"}
        style={[s.texto, { color: error ? tema.error : tema.aviso }]}
      >
        {mensaje}
      </Text>
      {alReintentar && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accion}
          disabled={reintentando}
          accessibilityState={{ busy: reintentando, disabled: reintentando }}
          onPress={alReintentar}
          style={s.reintentar}
        >
          <Text style={[s.accion, { color: error ? tema.error : tema.aviso }]}>{accion}</Text>
        </Pressable>
      )}
      {alCerrar && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso"
          onPress={alCerrar}
          style={s.cerrar}
        >
          <Text style={[s.aspa, { color: error ? tema.error : tema.aviso }]}>×</Text>
        </Pressable>
      )}
    </View>
  )
}
import { Pressable, StyleSheet, Text, View } from "react-native"

import { alto, espacio, radio, crearEstilos, useTema } from "../tema"

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    aviso: {
      minHeight: alto.tactil,
      borderRadius: radio.tarjetaInterna,
      paddingHorizontal: espacio[12],
      paddingVertical: espacio[8],
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
    },
    error: { backgroundColor: tema.errorSuave, borderWidth: 1, borderColor: tema.errorBorde },
    conexion: { backgroundColor: tema.acentoSuave },
    texto: { ...tipo.cuerpo, flex: 1 },
    cerrar: {
      minWidth: alto.tactil,
      minHeight: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
    },
    aspa: { fontFamily: tema.fuenteSemi, fontSize: 23 },
    reintentar: { minWidth: alto.tactil, minHeight: alto.tactil, justifyContent: "center" },
    accion: { fontFamily: tema.fuenteSemi, fontSize: 13 },
  }),
)
