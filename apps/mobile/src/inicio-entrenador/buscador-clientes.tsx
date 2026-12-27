import { useRef, useState } from "react"
import { Platform, StyleSheet, TextInput, View, type TextInputInstance } from "react-native"
import Svg, { Path } from "react-native-svg"

import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, espacio, radio, useTema } from "../tema"

/** El borde de foco rodea todo el campo. Borrar no obliga a reabrir el teclado. */
export function BuscadorClientes({
  texto,
  cambiar,
  etiqueta = "Buscar cliente",
  enFila = false,
}: {
  texto: string
  cambiar: (texto: string) => void
  etiqueta?: string
  enFila?: boolean
}): React.JSX.Element {
  const campo = useRef<TextInputInstance>(null)
  const [foco, enfocar] = useState(false)
  const { tema } = useTema()
  const s = useEstilos()
  const limpiar = () => {
    cambiar("")
    campo.current?.focus()
  }
  return (
    <View style={[s.buscador, enFila && s.enFila]}>
      <TextInput
        ref={campo}
        style={[s.campo, texto !== "" && s.conTexto]}
        value={texto}
        onChangeText={cambiar}
        placeholder="Buscar cliente"
        placeholderTextColor={tema.textoTenue}
        selectionColor={tema.acento}
        accessibilityLabel={etiqueta}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={() => enfocar(true)}
        onBlur={() => enfocar(false)}
        onKeyPress={({ nativeEvent }) => {
          if (nativeEvent.key === "Escape" && texto) limpiar()
        }}
      />
      {texto !== "" && (
        <Pulsable style={s.limpiar} accessibilityLabel="Borrar búsqueda" onPress={limpiar}>
          <View aria-hidden>
            <Svg width={18} height={18} viewBox="0 0 24 24">
              <Path
                d="M6 6l12 12M6 18 18 6"
                fill="none"
                stroke={tema.textoSecundario}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </Svg>
          </View>
        </Pulsable>
      )}
      <View style={[s.borde, foco && s.foco]} pointerEvents="none" aria-hidden />
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    buscador: {
      justifyContent: "center",
      backgroundColor: tema.superficie,
      borderRadius: radio.campo,
    },
    enFila: { flex: 1, minWidth: 132 },
    borde: {
      ...StyleSheet.absoluteFill,
      borderWidth: 1,
      borderColor: tema.borde,
      borderRadius: radio.campo,
    },
    foco: { borderColor: tema.acento, borderWidth: 2 },
    campo: {
      ...tipo.cuerpo,
      color: tema.texto,
      minWidth: 0,
      minHeight: 48,
      paddingHorizontal: espacio[12],
      paddingVertical: espacio[8],
      ...(Platform.OS === "web" && { outlineWidth: 0 }),
    },
    conTexto: { paddingRight: 48 },
    limpiar: {
      position: "absolute",
      right: 2,
      alignItems: "center",
      justifyContent: "center",
      width: 44,
      height: 44,
      borderRadius: 22,
    },
  }),
)
