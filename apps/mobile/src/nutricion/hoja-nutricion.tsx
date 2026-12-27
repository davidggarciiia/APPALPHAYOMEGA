import type { ReactNode } from "react"
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native"
import { Modal } from "../componentes/modal"
import { SafeAreaView } from "react-native-safe-area-context"
import { Pulsable } from "../componentes/pulsable"
import { useMovimientoReducido } from "../componentes/movimiento"
import { crearEstilos, espacio } from "../tema"

/** Mantiene el cierre disponible incluso en menús largos. */
export function HojaNutricion({
  titulo,
  cerrar,
  etiquetaCierre,
  children,
  pie,
  seccion,
}: {
  titulo: string
  cerrar: () => void
  etiquetaCierre: string
  children: ReactNode
  pie?: ReactNode
  seccion?: string
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  return (
    <Modal
      visible
      animationType={reducido ? "none" : "fade"}
      onRequestClose={cerrar}
      {...(Platform.OS === "web" ? { "aria-label": titulo } : {})}
    >
      <SafeAreaView style={s.pantalla} accessibilityViewIsModal>
        <View style={s.cabecera}>
          <Text style={s.leyenda}>{titulo}</Text>
          <Pulsable style={s.cerrar} accessibilityLabel={etiquetaCierre} onPress={cerrar}>
            <Text style={s.enlace}>Cerrar</Text>
          </Pulsable>
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          key={seccion}
          contentContainerStyle={s.contenido}
        >
          {children}
        </ScrollView>
        {pie && <View style={s.pie}>{pie}</View>}
      </SafeAreaView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: tema.fondo },
    cerrar: { justifyContent: "center", paddingHorizontal: espacio[8] },
    cabecera: {
      width: "100%",
      maxWidth: 680,
      alignSelf: "center",
      borderBottomColor: tema.borde,
      borderBottomWidth: StyleSheet.hairlineWidth,
      paddingHorizontal: espacio[20],
      paddingVertical: espacio[8],
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: espacio[8],
      flexWrap: "wrap",
    },
    pie: {
      width: "100%",
      maxWidth: 680,
      alignSelf: "center",
      paddingHorizontal: espacio[20],
      paddingVertical: espacio[12],
      borderTopColor: tema.borde,
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    contenido: {
      width: "100%",
      maxWidth: 680,
      alignSelf: "center",
      padding: espacio[20],
      gap: espacio[16],
    },
    leyenda: { ...tipo.micro, color: tema.textoTenue },
    enlace: { ...tipo.fila, color: tema.acento },
  }),
)
