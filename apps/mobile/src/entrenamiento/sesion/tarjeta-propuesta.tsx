import { StyleSheet, Text, View } from "react-native"

import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, radio } from "../../tema"
import { decimal } from "./campos-serie"
import type { PropuestaDeRegistro } from "../apoyo-registro"
import { pesosLegibles } from "./modelo"

/** El peso que toca, por qué y un solo toque para aceptarlo o quedarse donde estaba. */
export function TarjetaPropuesta({
  propuesta,
  pesoActual,
  bloqueado = false,
  poner,
  descartada = false,
  alternarPesos,
}: {
  propuesta: PropuestaDeRegistro
  /** Lo que enseña ahora el control de peso. */
  pesoActual?: string
  bloqueado?: boolean
  poner?: (pesoKg: number) => void
  descartada?: boolean
  alternarPesos?: (aceptar: boolean) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tipo, titulo, motivo, pesoKg, desdeKg } = propuesta
  const puesto = pesoKg !== null && pesoActual === decimal(pesoKg)
  const otro = tipo === "igual" || pesoKg === null ? null : puesto ? desdeKg : pesoKg
  const pesos = pesosLegibles(propuesta)
  const accion =
    pesos && alternarPesos
      ? {
          texto: descartada ? "Poner estos pesos" : "Deshacer pesos",
          pulsar: () => alternarPesos(descartada),
        }
      : poner && otro !== null
        ? {
            texto: (puesto ? "Seguir con " : "Poner ") + decimal(otro) + " kg",
            pulsar: () => poner(otro),
          }
        : null
  return (
    <View style={[s.tarjeta, tipo === "sube" && s.sube, tipo === "baja" && s.baja]}>
      <View
        style={s.textos}
        accessible
        accessibilityLabel={[titulo, pesos, motivo].filter(Boolean).join(". ")}
        accessibilityLiveRegion="polite"
      >
        <Text style={[s.titulo, tipo === "sube" && s.tituloSube, tipo === "baja" && s.tituloBaja]}>
          {titulo}
        </Text>
        {pesos && <Text style={s.pesos}>{pesos}</Text>}
        <Text style={s.motivo}>{motivo}</Text>
      </View>
      {accion && (
        <Pulsable
          accessibilityRole="button"
          accessibilityState={{ disabled: bloqueado }}
          disabled={bloqueado}
          style={s.accion}
          onPress={accion.pulsar}
        >
          <Text style={s.textoAccion}>{accion.texto}</Text>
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
    textos: { flexGrow: 1, flexShrink: 1, flexBasis: 170, minWidth: 0, gap: 1 },
    pesos: { fontFamily: tema.fuenteSemi, fontSize: 14, lineHeight: 20, color: tema.texto },
    titulo: { fontFamily: tema.fuenteBoton, fontSize: 16, lineHeight: 22, color: tema.texto },
    tituloSube: { color: tema.acento },
    tituloBaja: { color: tema.aviso },
    motivo: { ...tipo.secundario, fontSize: 14, lineHeight: 19, color: tema.textoSecundario },
    accion: { minHeight: 44, minWidth: 44, maxWidth: "100%", justifyContent: "center" },
    textoAccion: { fontFamily: tema.fuenteSemi, fontSize: 14, color: tema.acento },
  }),
)
