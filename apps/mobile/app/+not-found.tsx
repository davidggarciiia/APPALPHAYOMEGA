import { useRouter } from "expo-router"
import { ScrollView, StyleSheet } from "react-native"

import { EstadoVacio } from "../src/componentes/estado-vacio"

/**
 * Cualquier ruta que no exista acaba aqui.
 *
 * Sin esta pantalla, un enlace mal formado dejaba al usuario ante un error en
 * crudo de Expo Router, que en una app publicada es una pantalla de fallo sin
 * ninguna salida.
 */
export default function NoEncontrada(): React.JSX.Element {
  const router = useRouter()
  return (
    <ScrollView contentContainerStyle={estilos.pantalla}>
      <EstadoVacio
        icono="buscar"
        titulo="No la encontramos"
        texto="Esta pantalla no existe. Si has llegado desde un enlace de correo, puede que haya caducado."
        accion={{ texto: "Volver al inicio", pulsar: () => router.dismissTo("/") }}
      />
    </ScrollView>
  )
}

const estilos = StyleSheet.create({ pantalla: { flexGrow: 1, justifyContent: "center" } })
