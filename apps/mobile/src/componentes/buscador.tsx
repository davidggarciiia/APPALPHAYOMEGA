import { useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from "react-native"
import Svg, { Circle, Path } from "react-native-svg"

import { Pulsable } from "./pulsable"
import { useMovimientoReducido } from "./movimiento"
import { crearEstilos, espacio, radio, useTema } from "../tema"

/** El borde de foco rodea todo el campo. Borrar no obliga a reabrir el teclado. */
export function Buscador({
  texto,
  cambiar,
  etiqueta,
  placeholder,
  enFila = false,
  confirmar,
  alEnfocar,
  maximo,
  actualizando = false,
  enfocarAlAbrir = false,
}: {
  texto: string
  cambiar: (texto: string) => void
  etiqueta: string
  placeholder: string
  enFila?: boolean
  confirmar?: () => void
  alEnfocar?: (foco: boolean) => void
  maximo?: number
  actualizando?: boolean
  enfocarAlAbrir?: boolean
}): React.JSX.Element {
  const campo = useRef<TextInputInstance>(null)
  // Al soltar Escape se cierran los diálogos web. Si ya se usó para vaciar
  // la consulta, que no cierre además la ventana.
  const escapeConsumido = useRef(false)
  const [foco, enfocar] = useState(false)
  const { tema } = useTema()
  const s = useEstilos()
  const limpiar = () => {
    cambiar("")
    campo.current?.focus()
  }
  return (
    <View
      style={[s.buscador, enFila && s.enFila]}
      onKeyUp={
        Platform.OS === "web"
          ? (evento) => {
              if (!("key" in evento.nativeEvent) || evento.nativeEvent.key !== "Escape") return
              if (escapeConsumido.current) evento.stopPropagation()
              escapeConsumido.current = false
            }
          : undefined
      }
    >
      <Indicador ocupado={actualizando} />
      <TextInput
        ref={campo}
        autoFocus={enfocarAlAbrir}
        style={[s.campo, texto !== "" && s.conTexto]}
        value={texto}
        onChangeText={cambiar}
        maxLength={maximo}
        placeholder={placeholder}
        onSubmitEditing={confirmar}
        placeholderTextColor={tema.textoTenue}
        selectionColor={tema.acento}
        accessibilityLabel={etiqueta}
        accessibilityState={{ busy: actualizando }}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={() => {
          enfocar(true)
          alEnfocar?.(true)
        }}
        onBlur={() => {
          escapeConsumido.current = false
          enfocar(false)
          alEnfocar?.(false)
        }}
        onKeyPress={(evento) => {
          if (evento.nativeEvent.key === "Escape" && texto) {
            escapeConsumido.current = true
            evento.stopPropagation?.()
            limpiar()
          }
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

// La lupa reserva el espacio. Si llega pronto la respuesta no se ve un destello de carga.
function Indicador({ ocupado }: { ocupado: boolean }): React.JSX.Element {
  const [mostrar, cambiar] = useState(false)
  const reducido = useMovimientoReducido()
  const { tema } = useTema()
  const s = useEstilos()
  useEffect(() => {
    if (!ocupado) {
      cambiar(false)
      return
    }
    const reloj = setTimeout(() => cambiar(true), 160)
    return () => clearTimeout(reloj)
  }, [ocupado])
  return (
    <View style={s.lupa} pointerEvents="none">
      {ocupado && mostrar ? (
        reducido ? (
          <View accessible accessibilityLabel="Actualizando resultados">
            <Svg width={20} height={8} viewBox="0 0 20 8" fill={tema.acento}>
              <Circle cx={3} cy={4} r={2} />
              <Circle cx={10} cy={4} r={2} />
              <Circle cx={17} cy={4} r={2} />
            </Svg>
          </View>
        ) : (
          <ActivityIndicator
            size="small"
            accessibilityLabel="Actualizando resultados"
            color={tema.acento}
          />
        )
      ) : (
        <View aria-hidden>
          <Svg
            width={19}
            height={19}
            viewBox="0 0 24 24"
            fill="none"
            stroke={tema.textoTenue}
            strokeWidth={2}
          >
            <Circle cx={10} cy={10} r={6.8} />
            <Path d="m15.4 15.4 5 5" strokeLinecap="round" />
          </Svg>
        </View>
      )}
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
      paddingLeft: 41,
      paddingRight: espacio[12],
      paddingVertical: espacio[8],
      borderRadius: radio.campo,
      ...(Platform.OS === "web" && { outlineWidth: 0, outlineColor: "transparent" }),
    },
    lupa: {
      position: "absolute",
      left: 10,
      width: 24,
      height: 24,
      justifyContent: "center",
      alignItems: "center",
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
