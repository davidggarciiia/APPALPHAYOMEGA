import { StyleSheet, Text, View } from "react-native"

import { ConectaIa } from "../src/conexion-ia/conecta-ia"
import { useSesion } from "../src/sesion"
import { useTema } from "../src/tema"

export default function RutaConectaIa(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const { tema, tipo } = useTema()
  const rol = estado.fase === "dentro" ? estado.usuario.rol : null
  if (estado.fase !== "dentro" || (rol !== "entrenador" && rol !== "nutricionista"))
    return (
      <View style={s.aviso}>
        <Text style={[tipo.cuerpo, { color: tema.texto }]} accessibilityRole="alert">
          Esta pantalla requiere una cuenta de entrenador o de nutricionista.
        </Text>
      </View>
    )
  // Las conexiones no pasan de una cuenta a otra.
  return <ConectaIa key={estado.usuario.id} pedir={pedir} rol={rol} />
}

const s = StyleSheet.create({ aviso: { padding: 20 } })
