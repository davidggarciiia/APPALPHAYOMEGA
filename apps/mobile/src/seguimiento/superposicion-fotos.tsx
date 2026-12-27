import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { PanResponder, Platform, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import { Icono } from "../componentes/iconos"
import { CURVA, DURACION, useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { crearEstilos, useTema } from "../tema"

const acotar = (n: number) => Math.round(Math.min(100, Math.max(0, n)))
const PASOS = [
  [100, "Primera"],
  [50, "Mitad"],
  [0, "Segunda"],
] as const
// Dos columnas de 128 puntos y la separación. Con texto ampliado se vuelve a una columna.
const ANCHO_MINIMO = 268

/** El recorte mueve solo la ventana visible. Las imágenes conservan su escala, su enlace y su montaje. */
export function ParDeFotos({
  primera,
  segunda,
  superponer,
  fechas,
  pareja,
}: {
  pareja?: string
  primera: ReactNode
  segunda: ReactNode
  superponer: boolean
  fechas: [string, string]
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const { fontScale = 1 } = useWindowDimensions()
  const [ancho, setAncho] = useState(0)
  const [porcentaje, setPorcentaje] = useState(50)
  const posicion = useSharedValue(50)
  const inicio = useRef(50)
  // El recorte y la imagen se desplazan exactamente en sentidos opuestos.
  // El tamaño de las imágenes queda fijo durante todo el gesto.
  const ventana = useAnimatedStyle(() => ({
    transform: [{ translateX: superponer ? (ancho * (posicion.value - 100)) / 100 : 0 }],
  }))
  const compensacion = useAnimatedStyle(() => ({
    transform: [{ translateX: superponer ? (ancho * (100 - posicion.value)) / 100 : 0 }],
  }))
  const pomo = useAnimatedStyle(() => {
    const x = 1 + ((ancho - 2) * posicion.value) / 100
    return { transform: [{ translateX: Math.max(0, 23 - x) - Math.max(0, x - (ancho - 23)) }] }
  })
  const anterior = useRef(pareja)
  useLayoutEffect(() => {
    if (anterior.current !== pareja) {
      anterior.current = pareja
      cancelAnimation(posicion)
      posicion.value = 50
      setPorcentaje(50)
    } else if (!superponer || reducido) {
      cancelAnimation(posicion)
      posicion.value = porcentaje
    }
  }, [pareja, superponer, reducido, porcentaje, posicion])
  const cursor = useAnimatedStyle(() => ({
    transform: [{ translateX: ((ancho - 2) * posicion.value) / 100 }],
  }))
  const mover = (n: number) => {
    const valor = acotar(n)
    setPorcentaje(valor)
    cancelAnimation(posicion)
    posicion.value = reducido
      ? valor
      : withTiming(valor, { duration: DURACION.normal, easing: CURVA.entrada })
  }
  const arrastre = useMemo(() => {
    const valor = (dx: number) => acotar(inicio.current + (100 * dx) / Math.max(1, ancho))
    const soltar = () => setPorcentaje(acotar(posicion.value))
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        cancelAnimation(posicion)
        inicio.current = posicion.value
      },
      onPanResponderMove: (_, g) => {
        posicion.value = valor(g.dx)
      },
      onPanResponderRelease: soltar,
      onPanResponderTerminate: soltar,
    })
  }, [ancho, posicion])
  const lado = ancho >= ANCHO_MINIMO * Math.max(1, fontScale) && !!segunda
  return (
    <View style={s.grupo}>
      {superponer && (
        <View style={s.fechas}>
          {fechas.map((fecha, i) => (
            <Text key={i} style={[s.dia, i === 1 && s.derecha]}>
              {fecha}
            </Text>
          ))}
        </View>
      )}
      <View
        testID="fotos-comparadas"
        onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
        style={superponer ? s.superpuestas : [s.par, lado ? s.lado : s.columna]}
      >
        <Animated.View style={[superponer ? s.recorte : lado ? s.mitad : s.sola, ventana]}>
          <Animated.View style={[superponer ? s.fondo : undefined, compensacion]}>
            {primera}
          </Animated.View>
        </Animated.View>
        {segunda && <View style={superponer ? s.fondo : lado ? s.mitad : s.sola}>{segunda}</View>}
        {superponer && (
          <View
            {...arrastre.panHandlers}
            testID="deslizador-fotos"
            style={s.control}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Parte visible de la primera foto"
            accessibilityValue={{ min: 0, max: 100, now: porcentaje, text: porcentaje + " %" }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={({ nativeEvent }) =>
              mover(porcentaje + (nativeEvent.actionName === "increment" ? 10 : -10))
            }
            {...(Platform.OS === "web"
              ? {
                  tabIndex: 0,
                  "aria-valuemin": 0,
                  "aria-valuemax": 100,
                  "aria-valuenow": porcentaje,
                  "aria-valuetext": porcentaje + " %",
                  onKeyDown: (e: { nativeEvent: { key: string }; preventDefault: () => void }) => {
                    if (
                      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(
                        e.nativeEvent.key,
                      )
                    )
                      return
                    e.preventDefault()
                    mover(
                      e.nativeEvent.key === "Home"
                        ? 0
                        : e.nativeEvent.key === "End"
                          ? 100
                          : porcentaje +
                            (["ArrowUp", "ArrowRight"].includes(e.nativeEvent.key) ? 10 : -10),
                    )
                  },
                }
              : {})}
          >
            <Animated.View style={[s.linea, cursor]} pointerEvents="none">
              <Animated.View style={[s.pomo, pomo]}>
                <Icono nombre="atras" color={tema.sobreAcento} tamano={16} />
                <Icono nombre="adelante" color={tema.sobreAcento} tamano={16} />
              </Animated.View>
            </Animated.View>
          </View>
        )}
      </View>
      {superponer && (
        <>
          <View style={s.fechas}>
            {PASOS.map(([n, texto]) => (
              <Pulsable
                key={n}
                accessibilityState={{ selected: n === porcentaje }}
                onPress={() => mover(n)}
                style={[s.boton, porcentaje === n && s.seleccion]}
              >
                <Text style={s.rotulo}>{texto}</Text>
              </Pulsable>
            ))}
          </View>
          <Text style={s.ayuda}>
            Desliza la línea para comparar. Puedes cambiar las fechas en paralelo.
          </Text>
        </>
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    grupo: { gap: 10 },
    par: { gap: 12 },
    lado: { flexDirection: "row", alignItems: "flex-start" },
    columna: { flexDirection: "column", alignItems: "center" },
    mitad: { flex: 1, minWidth: 0 },
    sola: { width: "100%", maxWidth: 480 },
    fechas: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
    dia: { flex: 1, color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 14 },
    derecha: { textAlign: "right" },
    superpuestas: {
      width: "100%",
      alignSelf: "center",
      maxWidth: 410,
      aspectRatio: 3 / 4,
      overflow: "hidden",
      borderRadius: 14,
      backgroundColor: tema.hundido,
    },
    fondo: { ...StyleSheet.absoluteFill },
    recorte: { ...StyleSheet.absoluteFill, overflow: "hidden", zIndex: 1 },
    control: {
      ...StyleSheet.absoluteFill,
      zIndex: 2,
      ...(Platform.OS === "web"
        ? { touchAction: "pan-y" as const, cursor: "pointer" as const }
        : {}),
    },
    linea: {
      width: 2,
      backgroundColor: tema.boton,
      height: "100%",
      justifyContent: "center",
      alignItems: "center",
    },
    pomo: {
      height: 40,
      width: 40,
      borderRadius: 20,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tema.boton,
    },
    boton: {
      flexGrow: 1,
      flexBasis: 74,
      borderRadius: 24,
      borderColor: tema.bordeFuerte,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
    },
    seleccion: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    rotulo: { fontSize: 14, fontFamily: tema.fuenteSemi, color: tema.texto, textAlign: "center" },
    ayuda: { fontFamily: tema.fuenteTexto, fontSize: 13, lineHeight: 19, color: tema.textoTenue },
  }),
)
