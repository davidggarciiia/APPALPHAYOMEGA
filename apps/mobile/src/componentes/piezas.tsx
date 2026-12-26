import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated"

import { alto, espacio, radio, crearEstilos } from "../tema"
import { INDICADOR, useMovimientoReducido } from "./movimiento"

export function Chip({
  texto,
  activo = false,
  onPress,
  deshabilitado = false,
  etiqueta = texto,
}: {
  texto: string
  activo?: boolean
  onPress: () => void
  deshabilitado?: boolean
  etiqueta?: string
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ selected: activo, disabled: deshabilitado }}
      disabled={deshabilitado}
      hitSlop={2}
      onPress={onPress}
      style={[s.chip, activo && s.chipActivo, deshabilitado && s.deshabilitado]}
    >
      <Text style={[s.textoChip, activo && s.textoActivo]}>{texto}</Text>
    </Pressable>
  )
}

export function Pestanas<T extends string>({
  opciones,
  activa,
  cambiar,
  bloquearCambio = false,
  variante = "subrayado",
  compactas = false,
}: {
  opciones: ReadonlyArray<{ valor: T; texto: string; textoCorto?: string }>
  compactas?: boolean
  activa: T
  cambiar: (valor: T) => void
  bloquearCambio?: boolean
  variante?: "subrayado" | "pil"
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const scroll = useRef<ScrollViewInstance>(null)
  const [medidas, fijarMedidas] = useState<Record<string, { x: number; width: number }>>({})
  const [ancho, fijarAncho] = useState(0)
  const x = useSharedValue(0)
  const largo = useSharedValue(0)
  const colocado = useRef(false)
  const medida = medidas[activa]
  const pil = variante === "pil"
  const abreviar =
    compactas &&
    ancho > 0 &&
    (ancho < 332 || (opciones.length >= 5 && ancho / opciones.length < 88))
  const estrechas = abreviar || (compactas && ancho > 0 && ancho < 374)
  const anchoBase = pil ? (medida?.width ?? 0) : 1
  useEffect(() => {
    cancelAnimation(x)
    cancelAnimation(largo)
    if (!medida) return
    const animar = !reducido && colocado.current
    x.value = animar ? withSpring(medida.x, INDICADOR) : medida.x
    largo.value = animar ? withSpring(medida.width, INDICADOR) : medida.width
    colocado.current = true
    scroll.current?.scrollTo({
      x: Math.max(0, medida.x - (ancho - medida.width) / 2),
      animated: animar,
    })
    return () => {
      cancelAnimation(x)
      cancelAnimation(largo)
    }
  }, [medida, ancho, reducido, x, largo])
  const indicador = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { scaleX: anchoBase > 0 ? largo.value / anchoBase : 0 }],
  }))
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={(evento) => fijarAncho(evento.nativeEvent.layout.width)}
      style={[s.pestanas, pil && s.segmentado]}
      contentContainerStyle={[
        s.filaPestanas,
        pil && s.filaSegmentada,
        !pil && estrechas && s.filaBreve,
      ]}
      accessibilityRole="tablist"
    >
      <Animated.View
        testID={pil ? "pestanas-segmento" : "pestanas-indicador"}
        pointerEvents="none"
        accessible={false}
        style={[s.indicador, pil && s.segmentoActivo, { width: anchoBase }, indicador]}
      />
      {opciones.map((opcion) => {
        const elegida = opcion.valor === activa
        const visible = abreviar && opcion.textoCorto ? opcion.textoCorto : opcion.texto
        return (
          <Pressable
            key={opcion.valor}
            accessibilityRole="tab"
            accessibilityLabel={
              Platform.OS === "web" && !opcion.texto.includes(visible)
                ? visible + " · " + opcion.texto
                : opcion.texto
            }
            accessibilityState={{ selected: elegida, disabled: bloquearCambio && !elegida }}
            disabled={bloquearCambio && !elegida}
            onPress={() => cambiar(opcion.valor)}
            onLayout={(evento) => {
              const { x: posicion, width } = evento.nativeEvent.layout
              fijarMedidas((previas) =>
                previas[opcion.valor]?.x === posicion && previas[opcion.valor]?.width === width
                  ? previas
                  : { ...previas, [opcion.valor]: { x: posicion, width } },
              )
            }}
            style={({ pressed }) => [
              s.pestana,
              pil && s.pestanaSegmentada,
              pil && estrechas && s.segmentoBreve,
              (pressed || (bloquearCambio && !elegida)) && s.deshabilitado,
            ]}
          >
            <Text style={[s.textoPestana, estrechas && s.textoBreve, elegida && s.textoActivo]}>
              {visible}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

export type VarianteTarjeta = "normal" | "destacada" | "aviso" | "lista"

export function Tarjeta({
  children,
  variante = "normal",
}: {
  children: ReactNode
  variante?: VarianteTarjeta
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View
      testID="tarjeta"
      style={[
        s.tarjeta,
        variante === "lista" && s.lista,
        variante === "destacada" && s.destacada,
        variante === "aviso" && s.aviso,
      ]}
    >
      {children}
    </View>
  )
}

export function Fila({
  children,
  primera = false,
}: {
  children: ReactNode
  primera?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  return (
    <View testID="tarjeta-fila" style={[s.fila, !primera && s.separada]}>
      {children}
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    chip: {
      minHeight: 40,
      paddingHorizontal: espacio[16],
      borderRadius: radio.pastilla,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      justifyContent: "center",
      backgroundColor: tema.superficie,
    },
    chipActivo: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    textoChip: {
      color: tema.textoTenue,
      fontFamily: tema.fuenteSemi,
      fontSize: 14,
    },
    deshabilitado: { opacity: 0.5 },
    pestanas: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: tema.borde },
    filaPestanas: { flexDirection: "row", gap: espacio[24] },
    pestana: { minWidth: alto.tactil, minHeight: alto.tactil, justifyContent: "center" },
    textoPestana: { color: tema.textoTenue, fontFamily: tema.fuenteSemi, fontSize: 16 },
    textoActivo: { color: tema.acento },
    indicador: {
      position: "absolute",
      left: 0,
      bottom: 0,
      width: 1,
      height: 2,
      backgroundColor: tema.acento,
      transformOrigin: "left center",
    },
    segmentado: {
      borderBottomWidth: 0,
      borderRadius: radio.campo,
      backgroundColor: tema.superficie,
    },
    filaSegmentada: { flexGrow: 1, gap: espacio[4] },
    filaBreve: { flexGrow: 1, justifyContent: "space-between", gap: 6 },
    segmentoBreve: { paddingHorizontal: 6 },
    textoBreve: { fontSize: 14, textAlign: "center" },
    pestanaSegmentada: {
      flexGrow: 1,
      flexShrink: 0,
      alignItems: "center",
      paddingHorizontal: espacio[12],
      borderRadius: radio.campo,
    },
    segmentoActivo: {
      backgroundColor: tema.superficieAlta,
      top: 0,
      height: "100%",
      borderRadius: radio.campo,
    },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
    },
    lista: { padding: 0, paddingHorizontal: espacio[16] },
    destacada: { borderWidth: 1, borderColor: tema.bordeDestacado },
    aviso: { borderWidth: 1, borderColor: tema.avisoBorde },
    fila: {
      minHeight: 56,
      paddingVertical: espacio[12],
      flexDirection: "row",
      gap: espacio[12],
      alignItems: "center",
    },
    separada: { borderTopWidth: 1, borderTopColor: tema.borde },
  }),
)
