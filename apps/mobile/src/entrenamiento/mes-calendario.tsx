import type { ReactNode } from "react"
import { StyleSheet, Text, View } from "react-native"
import Animated, { useAnimatedStyle } from "react-native-reanimated"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { useEntrada } from "../componentes/transiciones"
import { crearEstilos, useTema } from "../tema"
import { sumarDias } from "./fechas"

export const DIAS = ["L", "M", "X", "J", "V", "S", "D"] as const
const formato = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})

export function NavegacionMes({
  mes,
  cambiar,
}: {
  mes: string
  cambiar: (paso: number) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const titulo = formato.format(new Date(`${mes}-01T00:00:00Z`))
  const flecha = (paso: number) => (
    <Pulsable
      style={s.flecha}
      accessibilityLabel={paso < 0 ? "Mes anterior" : "Mes siguiente"}
      onPress={() => cambiar(paso)}
    >
      <Icono nombre={paso < 0 ? "atras" : "adelante"} color={tema.texto} tamano={20} />
    </Pulsable>
  )
  return (
    <View style={s.navegacion}>
      {flecha(-1)}
      <Text
        style={s.mes}
        accessibilityRole="header"
        accessibilityLabel={titulo}
        accessibilityLiveRegion="polite"
      >
        {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
      </Text>
      {flecha(1)}
    </View>
  )
}

/** Las letras, los huecos y las fechas comparten siete columnas incluso si el mes ocupa seis filas. */
export function filasDelMes(mes: string): (string | null)[][] {
  const primero = mes + "-01"
  const inicio = new Date(primero + "T00:00:00Z")
  const espacios = (inicio.getUTCDay() + 6) % 7
  const cantidad = new Date(
    Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0),
  ).getUTCDate()
  return Array.from({ length: Math.ceil((espacios + cantidad) / 7) }, (_, semana) =>
    DIAS.map((_, columna) => {
      const dia = semana * 7 + columna - espacios
      return dia >= 0 && dia < cantidad ? sumarDias(primero, dia) : null
    }),
  )
}

export function CuadriculaMes({
  mes,
  direccion,
  dia,
}: {
  mes: string
  direccion: number
  dia: (fecha: string, alto: number) => ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const filas = filasDelMes(mes)
  // 4, 5 o 6 semanas mantienen estable la cabecera y la leyenda al navegar.
  const alto = Math.max(44, Math.ceil(260 / filas.length))
  const avance = useEntrada()
  const entrada = useAnimatedStyle(() => ({
    opacity: 0.7 + 0.3 * avance.value,
    transform: [{ translateX: direccion * 14 * (1 - avance.value) }],
  }))
  return (
    <View>
      <View style={s.semana} aria-hidden>
        {DIAS.map((d) => (
          <Text key={d} style={s.letra}>
            {d}
          </Text>
        ))}
      </View>
      <Animated.View style={entrada}>
        {filas.map((fila, n) => (
          <View key={n} style={s.fila}>
            {fila.map((fecha, i) => (fecha ? dia(fecha, alto) : <View style={s.hueco} key={i} />))}
          </View>
        ))}
      </Animated.View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    navegacion: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: tema.superficieAlta,
      borderRadius: 14,
    },
    flecha: {
      width: 44,
      minHeight: 44,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    mes: {
      flex: 1,
      fontSize: 17,
      fontFamily: tema.fuenteSemi,
      textAlign: "center",
      color: tema.texto,
    },
    semana: { flexDirection: "row", paddingVertical: 12 },
    letra: {
      flex: 1,
      textAlign: "center",
      fontSize: 13,
      fontFamily: tema.fuenteSemi,
      color: tema.textoTenue,
    },
    fila: { flexDirection: "row" },
    hueco: { flex: 1 },
  }),
)
