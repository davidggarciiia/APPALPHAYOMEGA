import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"

import { vibrar } from "../../componentes/botones"
import { ChipsRir } from "../../componentes/chips-rir"
import { Hoja } from "../../componentes/hoja"
import { crearEstilos } from "../../tema"
import { textoRir } from "./modelo"

type Props = {
  numero: number
  final: boolean
  objetivo: EjercicioPrescrito["rir"]
  valor: number | null
  bloqueado: boolean
  alCambiar: (n: number | null) => void
}

export function RirRegistro({
  numero,
  final,
  objetivo,
  valor,
  bloqueado,
  alCambiar,
}: Props): React.JSX.Element {
  const s = useEstilos()
  const [explicar, setExplicar] = useState(false)
  const etiqueta = final ? "RIR del ejercicio" : `RIR de la serie ${numero}`
  const seleccionar = (n: number): void => {
    if (bloqueado) return
    vibrar("suave")
    alCambiar(n === valor ? null : n)
  }
  return (
    <View>
      <View style={s.cabecera}>
        <Pressable
          style={s.boton}
          accessibilityRole="button"
          accessibilityLabel={final ? "RIR del ejercicio, qué significa" : "RIR, qué significa"}
          onPress={() => setExplicar(true)}
        >
          <Text style={s.titulo}>{final ? "RIR del ejercicio" : "RIR"}</Text>
          <Text style={s.ayuda}>?</Text>
        </Pressable>
        {objetivo && <Text style={s.detalle}>Objetivo · {textoRir(objetivo)}</Text>}
        {valor != null ? (
          <Pressable
            style={s.boton}
            accessibilityRole="button"
            disabled={bloqueado}
            accessibilityState={{ disabled: bloqueado }}
            accessibilityLabel="Quitar RIR"
            onPress={() => alCambiar(null)}
          >
            <Text style={s.quitar}>Quitar</Text>
          </Pressable>
        ) : (
          !objetivo && <Text style={s.detalle}>¿Cuántas te quedaban?</Text>
        )}
      </View>
      <ChipsRir
        registro
        valor={valor}
        objetivo={objetivo?.min}
        objetivoMaximo={objetivo?.max}
        deshabilitado={bloqueado}
        etiqueta={etiqueta}
        cambiar={seleccionar}
      />
      <Hoja visible={explicar} titulo="Repeticiones en reserva" alCerrar={() => setExplicar(false)}>
        <View style={s.explicacion}>
          <Text style={s.texto}>
            Al acabar la serie, ¿cuántas repeticiones más habrías podido hacer con la misma técnica?
          </Text>
          <Text style={s.ejemplo}>Si hiciste 8 y te quedaban otras 2, marca RIR 2.</Text>
          <Text style={s.texto}>
            Marca 0 si no te quedaba ninguna, o 5+ si podías hacer cinco o más.
          </Text>
          <Text style={s.texto}>Es opcional. Vuelve a tocar el número para quitarlo.</Text>
        </View>
      </Hoja>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      columnGap: 8,
    },
    boton: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, minWidth: 44 },
    titulo: { fontSize: 15, color: tema.texto, fontFamily: tema.fuenteBoton },
    ayuda: {
      fontSize: 12,
      textAlign: "center",
      color: tema.textoSecundario,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      borderRadius: 18,
      minWidth: 18,
      minHeight: 18,
      fontFamily: tema.fuenteSemi,
    },
    detalle: { fontSize: 14, color: tema.textoTenue, fontFamily: tema.fuenteSemi, flexShrink: 1 },
    quitar: { fontSize: 14, color: tema.acento, fontFamily: tema.fuenteSemi },
    explicacion: { maxWidth: 560, gap: 16, alignSelf: "center", paddingBottom: 8 },
    texto: { ...tipo.secundario, fontSize: 16, lineHeight: 24, color: tema.textoSecundario },
    ejemplo: { fontSize: 17, lineHeight: 25, color: tema.texto, fontFamily: tema.fuenteBoton },
  }),
)
