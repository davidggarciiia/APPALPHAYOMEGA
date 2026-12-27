import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"

import { ConfirmarSeleccion } from "./confirmar-seleccion"
import { radio, crearEstilos } from "../tema"

export type ChipsRirProps = {
  valor: number | null
  cambiar: (valor: number) => void
  objetivo?: number | null
  objetivoMaximo?: number
  registro?: boolean
  etiqueta?: string
  deshabilitado?: boolean
}

/** Selector compartido por el registro y el RIR objetivo del constructor. */
export function ChipsRir({
  valor,
  cambiar,
  objetivo,
  objetivoMaximo,
  registro = false,
  etiqueta = "Repeticiones en reserva",
  deshabilitado = false,
}: ChipsRirProps): React.JSX.Element {
  const s = useEstilos()
  const { width, fontScale } = useWindowDimensions()
  const estrecho = registro && width < 360
  const grande = registro && fontScale > 1.4
  return (
    <View
      style={[s.opciones, estrecho && s.juntas]}
      accessibilityRole="radiogroup"
      accessibilityLabel={etiqueta}
    >
      {[0, 1, 2, 3, 4, 5].map((rir) => {
        const elegido = valor === rir
        const meta = objetivo != null && rir >= objetivo && rir <= (objetivoMaximo ?? objetivo)
        const bajo = objetivo !== null && objetivo !== undefined && rir < objetivo
        const numero = (
          <Text
            style={[
              s.texto,
              elegido && s.textoElegido,
              bajo && !registro && s.textoBajo,
              registro && elegido && s.textoMarcado,
            ]}
          >
            {rir === 5 ? "5+" : rir}
          </Text>
        )
        return (
          <Pressable
            key={rir}
            accessibilityRole="radio"
            accessibilityLabel={`RIR ${rir === 5 ? "5 o más" : rir}${meta ? ", objetivo" : bajo ? ", por debajo del objetivo" : ""}`}
            accessibilityState={{ checked: elegido, disabled: deshabilitado }}
            aria-checked={elegido}
            disabled={deshabilitado}
            onPress={() => cambiar(rir)}
            style={[
              s.chip,
              registro && s.lectura,
              estrecho && s.estrecho,
              grande && s.grande,
              elegido && s.elegido,
              meta && s.objetivo,
              bajo && !registro && s.bajo,
              registro && elegido && s.marcado,
              deshabilitado && s.deshabilitado,
            ]}
          >
            {registro && elegido ? <ConfirmarSeleccion>{numero}</ConfirmarSeleccion> : numero}
          </Pressable>
        )
      })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    opciones: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    juntas: { gap: 2 },
    lectura: { flexBasis: 0, borderColor: tema.borde },
    estrecho: { minWidth: 44, minHeight: 44 },
    grande: { flexBasis: "30%" },
    marcado: { backgroundColor: tema.acento, borderColor: tema.acento, borderStyle: "solid" },
    textoMarcado: { color: tema.sobreAcento, fontFamily: tema.fuenteBoton },
    chip: {
      minWidth: 46,
      minHeight: 48,
      flexGrow: 1,
      borderRadius: radio.celda,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    elegido: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    objetivo: { borderColor: tema.acento, borderStyle: "dashed" },
    bajo: { borderColor: tema.aviso, borderStyle: "dashed" },
    texto: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 17,
      fontVariant: ["tabular-nums"],
    },
    textoElegido: { color: tema.acento },
    textoBajo: { color: tema.aviso },
    deshabilitado: { opacity: 0.5 },
  }),
)
