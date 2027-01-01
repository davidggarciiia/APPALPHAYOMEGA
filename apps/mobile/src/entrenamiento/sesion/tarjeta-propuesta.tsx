import { StyleSheet, Text, View } from "react-native"

import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, radio } from "../../tema"
import { decimal } from "./campos-serie"
import type { Propuesta } from "./propuesta-carga"

/** El peso que toca, por qué y un solo toque para aceptarlo o quedarse donde estaba. */
export function TarjetaPropuesta({
  propuesta,
  pesoActual,
  bloqueado = false,
  poner,
}: {
  propuesta: Propuesta
  /** Lo que enseña ahora el control de peso. */
  pesoActual?: string
  bloqueado?: boolean
  poner?: (pesoKg: number) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tipo, titulo, motivo, pesoKg, desdeKg } = propuesta
  const puesto = pesoKg !== null && pesoActual === decimal(pesoKg)
  const otro = tipo === "igual" || pesoKg === null ? null : puesto ? desdeKg : pesoKg
  return (
    <View style={[s.tarjeta, tipo === "sube" && s.sube, tipo === "baja" && s.baja]}>
      <View style={s.textos} accessible accessibilityLiveRegion="polite">
        <Text style={[s.titulo, tipo === "sube" && s.tituloSube, tipo === "baja" && s.tituloBaja]}>
          {titulo}
        </Text>
        <Text style={s.motivo}>{motivo}</Text>
      </View>
      {poner && otro !== null && (
        <Pulsable
          accessibilityRole="button"
          accessibilityState={{ disabled: bloqueado }}
          disabled={bloqueado}
          style={s.accion}
          onPress={() => poner(otro)}
        >
          <Text style={s.textoAccion}>
            {puesto ? "Seguir con" : "Poner"} {decimal(otro)} kg
          </Text>
        </Pulsable>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    tarjeta: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radio.celda,
      borderWidth: 1,
      borderColor: tema.borde,
      backgroundColor: tema.superficie,
    },
    sube: { borderColor: tema.acento },
    baja: { borderColor: tema.aviso },
    textos: { flexGrow: 1, flexShrink: 1, flexBasis: 170, gap: 1 },
    titulo: { fontFamily: tema.fuenteBoton, fontSize: 16, lineHeight: 22, color: tema.texto },
    tituloSube: { color: tema.acento },
    tituloBaja: { color: tema.aviso },
    motivo: { ...tipo.secundario, fontSize: 14, lineHeight: 19, color: tema.textoSecundario },
    accion: { minHeight: 44, justifyContent: "center" },
    textoAccion: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
  }),
)
