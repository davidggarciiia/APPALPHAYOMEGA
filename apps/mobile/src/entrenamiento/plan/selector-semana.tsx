import { Pressable, StyleSheet, Text, View } from "react-native"

import { Icono } from "../../componentes/iconos"
import { crearEstilos, useTema } from "../../tema"
import { sumarDias } from "../fechas"
import { fechaCorta } from "./modelo"

/** «21 sep — 27 sep» con las flechas de semana anterior y siguiente. */
export function SelectorDeSemana({
  semana,
  cambiarSemana,
}: {
  semana: string
  cambiarSemana: (dias: number) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  return (
    <View style={s.fila}>
      <Pressable
        style={s.flecha}
        accessibilityRole="button"
        accessibilityLabel="Semana anterior"
        onPress={() => cambiarSemana(-7)}
      >
        <Icono nombre="atras" color={tema.texto} tamano={20} />
      </Pressable>
      <Text style={s.intervalo}>
        {fechaCorta(semana)} — {fechaCorta(sumarDias(semana, 6))}
      </Text>
      <Pressable
        style={s.flecha}
        accessibilityRole="button"
        accessibilityLabel="Semana siguiente"
        onPress={() => cambiarSemana(7)}
      >
        <Icono nombre="adelante" color={tema.texto} tamano={20} />
      </Pressable>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    fila: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: tema.superficie,
      borderRadius: 14,
      minHeight: 48,
    },
    intervalo: {
      flex: 1,
      textAlign: "center",
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 17,
    },
    flecha: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
    },
  }),
)
