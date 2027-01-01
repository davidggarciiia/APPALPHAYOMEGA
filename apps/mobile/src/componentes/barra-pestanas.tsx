import { Fragment, useEffect } from "react"
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native"
import Animated, {
  cancelAnimation,
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"
import Svg, { Path } from "react-native-svg"

import emblema from "../../assets/emblema.webp"
import { alto, crearEstilos, topeDeLetra, useTema } from "../tema"
import { vibrar } from "./botones"
import { Icono, type NombreIcono } from "./iconos"
import { ANGULO, CURVA, INDICADOR, useMovimientoReducido } from "./movimiento"

type Destino = { clave: string; nombre: string; icono: NombreIcono }
const corte = 3 * Math.tan((ANGULO * Math.PI) / 180)

/** La selección pertenece al router; la barra solo representa y solicita el cambio. */
export function BarraPestanas({
  destinos,
  accion,
  activa,
  cargando,
  alCambiar,
}: {
  accion?: { nombre: string; etiqueta: string; pulsar: () => void }
  destinos: Destino[]
  activa: string | null
  cargando?: string | null
  alCambiar: (clave: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const indice = destinos.findIndex((d) => d.clave === activa)
  const centro = Math.floor(destinos.length / 2)
  const casilla = accion && indice >= centro ? indice + 1 : indice
  const total = destinos.length + (accion ? 1 : 0)
  const posicion = useSharedValue(casilla)
  const seleccion = useSharedValue(indice)
  const anterior = useSharedValue(indice)
  const tinte = useSharedValue(1)
  const ancho = useSharedValue(0)

  useEffect(() => {
    const cambia = seleccion.value !== indice
    anterior.value = seleccion.value
    seleccion.value = indice
    posicion.value = reducido || !cambia || indice < 0 ? casilla : withSpring(casilla, INDICADOR)
    tinte.value = reducido || !cambia ? 1 : 0
    if (!reducido && cambia) tinte.value = withTiming(1, { duration: 160, easing: CURVA.entrada })
    return () => {
      cancelAnimation(posicion)
      cancelAnimation(tinte)
    }
  }, [anterior, casilla, indice, posicion, reducido, seleccion, tinte])

  const indicador = useAnimatedStyle(() => ({
    opacity: indice < 0 || ancho.value === 0 ? 0 : 1,
    transform: [{ translateX: (posicion.value + 0.5) * (ancho.value / total) - 16 }],
  }))

  return (
    <View
      accessibilityRole={Platform.OS === "web" ? undefined : "tablist"}
      style={s.barra}
      onLayout={(evento) => {
        ancho.value = evento.nativeEvent.layout.width
      }}
    >
      <Animated.View
        style={[s.indicador, indicador]}
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width={32} height={3} viewBox="0 0 32 3">
          <Path d={`M${corte} 0H32L${32 - corte} 3H0Z`} fill={tema.acento} />
        </Svg>
      </Animated.View>
      {destinos.map((destino, i) => (
        <Fragment key={destino.clave}>
          {accion && i === centro && (
            <View style={s.centro}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={accion.nombre}
                onPress={() => {
                  vibrar("suave")
                  accion.pulsar()
                }}
                style={({ pressed }) => [s.accion, pressed && s.pulsado]}
              >
                <View aria-hidden style={s.rayo}>
                  <Image
                    source={emblema}
                    style={s.emblema}
                    resizeMode="contain"
                    accessible={false}
                  />
                </View>
                <Text
                  style={[s.etiqueta, s.etiquetaAccion]}
                  maxFontSizeMultiplier={topeDeLetra.pestana}
                >
                  {accion.etiqueta}
                </Text>
              </Pressable>
            </View>
          )}
          <Pestana
            destacado={!accion && destinos.length === 3 && i === centro}
            destino={destino}
            indice={i}
            seleccion={seleccion}
            anterior={anterior}
            tinte={tinte}
            activa={indice === i}
            cargando={cargando === destino.clave}
            alPulsar={() => {
              vibrar("suave")
              alCambiar(destino.clave)
            }}
          />
        </Fragment>
      ))}
    </View>
  )
}

function Pestana({
  destacado,
  destino,
  indice,
  seleccion,
  anterior,
  tinte,
  activa,
  cargando,
  alPulsar,
}: {
  destacado: boolean
  destino: Destino
  indice: number
  seleccion: SharedValue<number>
  anterior: SharedValue<number>
  tinte: SharedValue<number>
  activa: boolean
  cargando: boolean
  alPulsar: () => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const intensidad = useDerivedValue(() =>
    seleccion.value === indice ? tinte.value : anterior.value === indice ? 1 - tinte.value : 0,
  )
  const texto = useAnimatedStyle(() => ({
    color: interpolateColor(intensidad.value, [0, 1], [tema.textoTenue, tema.acento]),
  }))
  const icono = useAnimatedStyle(() => ({
    opacity: intensidad.value,
  }))
  return (
    <Pressable
      accessibilityRole={Platform.OS === "web" ? "link" : "tab"}
      aria-current={Platform.OS === "web" && activa ? "page" : undefined}
      aria-busy={cargando || undefined}
      accessibilityLabel={destino.nombre}
      accessibilityState={{ selected: activa, ...(cargando && { busy: true }) }}
      onPress={alPulsar}
      style={({ pressed }) => [s.destino, pressed && s.elegida]}
    >
      {cargando ? (
        <Icono nombre="reloj" color={tema.acento} />
      ) : destacado ? (
        <View style={s.botonCartera} aria-hidden>
          <Image
            source={emblema}
            style={s.emblemaPequeno}
            resizeMode="contain"
            accessible={false}
          />
        </View>
      ) : (
        <View accessible={false} importantForAccessibility="no-hide-descendants">
          <Icono nombre={destino.icono} color={tema.textoTenue} />
          <Animated.View style={[StyleSheet.absoluteFill, icono]}>
            <Icono nombre={destino.icono} color={tema.acento} />
          </Animated.View>
        </View>
      )}
      <Animated.Text style={[s.etiqueta, texto]} maxFontSizeMultiplier={topeDeLetra.pestana}>
        {destino.nombre}
      </Animated.Text>
    </Pressable>
  )
}

const useEstilos = crearEstilos(({ tema, claro }) =>
  StyleSheet.create({
    emblema: { width: 36, height: 43 },
    accion: {
      width: "100%",
      minHeight: 64,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
    },
    etiquetaAccion: { color: tema.acento },
    emblemaPequeno: { width: 30, height: 38 },
    botonCartera: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: claro ? "#100E0D" : "transparent",
      alignItems: "center",
      justifyContent: "center",
    },
    centro: { flex: 1, alignItems: "center", justifyContent: "center" },
    rayo: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: claro ? "#100E0D" : "transparent",
      borderRadius: 26,
    },
    pulsado: { transform: [{ scale: 0.94 }] },
    barra: { flexDirection: "row", minHeight: alto.barraPestanas, width: "100%" },
    indicador: { position: "absolute", top: 0, left: 0, width: 32, height: 3 },
    elegida: { backgroundColor: tema.suave, borderRadius: 12 },
    destino: {
      flex: 1,
      minWidth: 0,
      minHeight: alto.barraPestanas,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
    },
    etiqueta: { textAlign: "center", fontSize: 11, fontFamily: tema.fuenteSemi },
  }),
)
