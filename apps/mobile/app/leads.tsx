import { StyleSheet, Text, View } from "react-native"

import { useAbrirDetalle } from "../src/componentes/abrir-detalle"
import { BandejaLeads } from "../src/leads/leads"
import { useSesion } from "../src/sesion"
import { useTema } from "../src/tema"

export default function Leads(): React.JSX.Element {
  const { estado, pedir } = useSesion()
  const abrir = useAbrirDetalle()
  const { tema, tipo } = useTema()
  if (estado.fase !== "dentro" || estado.usuario.rol !== "entrenador")
    return (
      <View style={s.aviso}>
        <Text style={[tipo.cuerpo, { color: tema.texto }]} accessibilityRole="alert">
          Esta pantalla requiere una cuenta de entrenador.
        </Text>
      </View>
    )
  // Los datos de contacto no pasan de una cuenta a otra.
  return <BandejaLeads key={estado.usuario.id} pedir={pedir} abrir={abrir} />
}

const s = StyleSheet.create({ aviso: { padding: 20 } })
