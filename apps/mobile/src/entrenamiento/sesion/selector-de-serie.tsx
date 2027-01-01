import type { EjercicioPrescrito } from "@alpha-omega/shared"
import { useState } from "react"
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Animated from "react-native-reanimated"
import { CheckTrazado } from "../../componentes/check-trazado"
import { FlechaDesplegable } from "../../componentes/flecha-desplegable"
import { Hoja } from "../../componentes/hoja"
import { Icono } from "../../componentes/iconos"
import { Pulsable } from "../../componentes/pulsable"
import { useSubrayado } from "../../componentes/subrayado"
import { useCambioNumerico } from "../../componentes/transiciones"
import { crearEstilos, useTema } from "../../tema"
import type { SerieReal } from "./campos-serie"
import { alturaRegistro } from "./altura-registro"
import { registroEnDosColumnas, marcaDeSerie } from "./guia-series"

type Datos = {
  ejercicio: EjercicioPrescrito
  registros: ReadonlyMap<string, SerieReal>
  actual: string
  seleccionar: (id: string) => void
}

export function SelectorDeSerie(props: Datos): React.JSX.Element {
  const { width, height, fontScale = 1 } = useWindowDimensions()
  const doble = registroEnDosColumnas({ width, height, fontScale })
  const ancho = doble ? 246 : Math.min(width, 650) - 44
  const cantidad = props.ejercicio.series.length
  // Mantener una única fila. Cada cifra necesita sitio para la marca de realizada.
  if (cantidad * (Math.max(46, 22 + 20 * fontScale) + 6) > ancho + 6) {
    return <SelectorCompacto {...props} />
  }
  return <Opciones {...props} breve={cantidad * 88 * fontScale > ancho + 6} />
}

function SelectorCompacto({ ejercicio, registros, actual, seleccionar }: Datos): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [abierta, mostrar] = useState(false)
  const minima = alturaRegistro(useWindowDimensions()) === "minima"
  const indice = ejercicio.series.findIndex((f) => f.id === actual)
  const anterior = ejercicio.series[indice - 1]
  const siguiente = ejercicio.series[indice + 1]
  const contador = useCambioNumerico(indice + 1)
  const titulo = `Serie ${indice + 1} de ${ejercicio.series.length}`
  const registrada = registros.get(actual)
  const paso = (previa: boolean) => {
    const destino = previa ? anterior : siguiente
    return (
      <Pulsable
        accessibilityLabel={previa ? "Serie anterior" : "Serie siguiente"}
        accessibilityState={{ disabled: !destino }}
        disabled={!destino}
        onPress={() => destino && seleccionar(destino.id)}
        style={s.paso}
      >
        <Icono
          nombre={previa ? "atras" : "adelante"}
          color={destino ? tema.texto : tema.borde}
          tamano={20}
        />
      </Pulsable>
    )
  }
  return (
    <View style={[s.navegacion, minima && s.minima]}>
      {paso(true)}
      <Pulsable
        accessibilityLabel={titulo + ". Elegir otra serie de " + ejercicio.nombre}
        accessibilityState={{ expanded: abierta }}
        style={s.elegir}
        onPress={() => mostrar(true)}
      >
        {registrada?.hecha && <Icono nombre="hecho" color={tema.exito} tamano={18} />}
        <Animated.Text
          style={[
            s.serieTexto,
            s.textoActiva,
            s.centrada,
            registrada?.omitida && s.omitida,
            contador,
          ]}
        >
          {titulo}
        </Animated.Text>
        <FlechaDesplegable abierta={abierta} />
      </Pulsable>
      {paso(false)}
      <Hoja
        visible={abierta}
        titulo="Ir a una serie"
        anchoMaximo={530}
        alCerrar={() => mostrar(false)}
      >
        <Text style={s.ejercicio}>{ejercicio.nombre}</Text>
        <Opciones
          ejercicio={ejercicio}
          registros={registros}
          actual={actual}
          breve
          seleccionar={(id) => {
            mostrar(false)
            seleccionar(id)
          }}
        />
      </Hoja>
    </View>
  )
}

function Opciones({
  ejercicio,
  registros,
  actual,
  seleccionar,
  breve,
}: Datos & { breve: boolean }): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const subrayado = useSubrayado(actual)
  const minima = alturaRegistro(useWindowDimensions()) === "minima"
  return (
    <View style={s.series}>
      {ejercicio.series.map(({ id, tipoMedicion }, i) => {
        const real = registros.get(id)
        const activa = id === actual
        const estado = real?.hecha
          ? "registrada, " +
            marcaDeSerie(tipoMedicion, real) +
            (real.rir == null ? "" : ", RIR " + (real.rir === 5 ? "5 o más" : real.rir))
          : real?.omitida
            ? "omitida"
            : "pendiente"
        return (
          <Pressable
            key={id}
            onLayout={(evento) => subrayado.medir(id, evento)}
            accessibilityRole="button"
            aria-pressed={Platform.OS === "web" ? activa : undefined}
            accessibilityLabel={`Serie ${i + 1}, ${estado} — ${ejercicio.nombre}`}
            accessibilityState={{ selected: activa }}
            style={({ pressed }) => [
              s.serie,
              minima && s.minima,
              real?.hecha && s.hecha,
              activa && subrayado.estatico && s.activa,
              pressed && s.pulsado,
            ]}
            onPress={() => seleccionar(id)}
          >
            <CheckTrazado hecho={!!real?.hecha} color={activa ? tema.acento : tema.exito} />
            <View>
              <Text
                style={[
                  s.serieTexto,
                  real?.hecha && s.textoHecha,
                  real?.omitida && s.omitida,
                  activa && s.textoActiva,
                ]}
              >
                {breve ? "" : "Serie "}
                {i + 1}
              </Text>
              {real?.hecha && real.rir != null && (
                <Text style={s.rir}>RIR {real.rir === 5 ? "5+" : real.rir}</Text>
              )}
            </View>
          </Pressable>
        )
      })}
      {subrayado.linea}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    navegacion: { flexDirection: "row", alignItems: "stretch", gap: 6, minHeight: 50 },
    minima: { minHeight: 44 },
    paso: {
      width: 48,
      alignItems: "center",
      justifyContent: "center",
      borderBottomWidth: 2,
      borderColor: tema.borde,
    },
    elegir: {
      flex: 1,
      flexDirection: "row",
      gap: 6,
      justifyContent: "center",
      alignItems: "center",
      borderBottomWidth: 2,
      borderColor: tema.acento,
    },
    centrada: { textAlign: "center" },
    ejercicio: { ...tipo.fila, color: tema.textoSecundario, marginBottom: 8 },
    series: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    serie: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 46,
      minWidth: 44,
      minHeight: 50,
      borderBottomWidth: 2,
      borderColor: tema.borde,
      justifyContent: "center",
      alignItems: "center",
      gap: 3,
      flexDirection: "row",
    },
    serieTexto: {
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
      color: tema.textoSecundario,
      flexShrink: 1,
    },
    rir: { fontFamily: tema.fuenteSemi, fontSize: 12, color: tema.textoTenue },
    hecha: { borderColor: tema.exitoBorde },
    textoHecha: { color: tema.exito },
    omitida: { textDecorationLine: "line-through" },
    activa: { borderColor: tema.acento },
    pulsado: { opacity: 0.72 },
    textoActiva: { fontFamily: tema.fuenteBoton, color: tema.acento },
  }),
)
