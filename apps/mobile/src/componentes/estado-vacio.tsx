import { StyleSheet, Text, View } from "react-native"

import { crearEstilos, useTema } from "../tema"
import { BotonPrincipal } from "./botones"
import { Icono, type NombreIcono } from "./iconos"

/**
 * Pantalla a la que aún no ha llegado contenido: un icono, qué falta y por qué,
 * centrados en el espacio libre en lugar de una frase suelta arriba del todo.
 * Si quien la ve puede llenarla, `accion` ofrece ese primer paso ahí mismo.
 */
export function EstadoVacio({
  icono,
  titulo,
  texto,
  accion,
}: {
  icono: NombreIcono
  titulo: string
  texto: string
  accion?: { texto: string; pulsar: () => void }
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={s.contenedor}>
      <View accessible={false} aria-hidden>
        <Icono nombre={icono} color={tema.acento} tamano={36} />
      </View>
      <Text style={s.titulo} accessibilityRole="header">
        {titulo}
      </Text>
      <Text style={s.texto}>{texto}</Text>
      {accion && <BotonPrincipal texto={accion.texto} onPress={accion.pulsar} />}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenedor: { alignItems: "center", gap: 12, paddingVertical: 72, paddingHorizontal: 24 },
    titulo: {
      color: tema.texto,
      fontFamily: tema.fuentePortada,
      fontSize: 32,
      lineHeight: 40,
      textAlign: "center",
      textTransform: "uppercase",
    },
    texto: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteTexto,
      fontSize: 15,
      lineHeight: 22,
      textAlign: "center",
      maxWidth: 320,
    },
  }),
)
