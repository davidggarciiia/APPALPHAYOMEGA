import { useLayoutEffect, useRef } from "react"
import { Platform, StyleSheet, Text, View, type ViewInstance } from "react-native"

import { Aparicion } from "../../componentes/aparicion"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { crearEstilos, useTema } from "../../tema"
import { lunesDeSemana, sumarDias } from "../fechas"
import { fechaCorta } from "./modelo"

/** El espacio entre flechas se conserva al pasar de la semana actual a otra. */
export function SelectorDeSemana({
  semana,
  cambiarSemana,
}: {
  semana: string
  cambiarSemana: (dias: number) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const actual = lunesDeSemana() === semana
  const intervalo = fechaCorta(semana) + " — " + fechaCorta(sumarDias(semana, 6))
  const rangoActual = useRef<ViewInstance>(null)
  const volverAlCentro = useRef(false)
  useLayoutEffect(() => {
    if (Platform.OS === "web" && actual && volverAlCentro.current) {
      volverAlCentro.current = false
      rangoActual.current?.focus()
    }
  }, [actual])
  const volver = () => {
    volverAlCentro.current = true
    // Solo fechas ISO de calendario, sin desfases de hora por cambios de horario.
    cambiarSemana((Date.parse(lunesDeSemana()) - Date.parse(semana)) / 86_400_000)
  }
  const rango = (
    <Aparicion key={semana} style={s.rango}>
      <Text style={s.intervalo} accessibilityLiveRegion="polite">
        {intervalo}
      </Text>
      {!actual && <Text style={s.hoy}>Volver a hoy</Text>}
    </Aparicion>
  )
  return (
    <View style={s.fila}>
      <Pulsable
        style={s.flecha}
        accessibilityLabel="Semana anterior"
        onPress={() => cambiarSemana(-7)}
      >
        <Icono nombre="atras" color={tema.texto} tamano={20} />
      </Pulsable>
      {actual ? (
        <View
          style={s.centro}
          ref={rangoActual}
          {...(Platform.OS === "web" ? { tabIndex: -1 as const } : {})}
        >
          {rango}
        </View>
      ) : (
        <Pulsable
          style={s.centro}
          accessibilityLabel={Platform.OS === "web" ? undefined : `${intervalo}. Volver a hoy`}
          onPress={volver}
        >
          {rango}
        </Pulsable>
      )}
      <Pulsable
        style={s.flecha}
        accessibilityLabel="Semana siguiente"
        onPress={() => cambiarSemana(7)}
      >
        <Icono nombre="adelante" color={tema.texto} tamano={20} />
      </Pulsable>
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
    centro: { flex: 1, minHeight: 48, justifyContent: "center", borderRadius: 12 },
    rango: { alignItems: "center", justifyContent: "center" },
    intervalo: {
      textAlign: "center",
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 17,
      lineHeight: 21,
    },
    hoy: {
      textAlign: "center",
      color: tema.acento,
      fontFamily: tema.fuenteSemi,
      fontSize: 13,
      lineHeight: 17,
    },
    flecha: {
      width: 44,
      height: 48,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 12,
    },
  }),
)
