import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import { cierreAlDesplazar } from "./cierre-teclado"
import { Modal } from "./modal"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { alto, espacio, radio, crearEstilos } from "../tema"
import { CURVA, HOJA, useMovimientoReducido } from "./movimiento"

export function Hoja({
  visible,
  alCerrar,
  titulo,
  accionCabecera,
  anchoMaximo,
  alNavegar,
  listaPropia = false,
  areaLectura,
  children,
}: {
  visible: boolean
  alCerrar: () => void
  titulo?: string
  accionCabecera?: ReactNode
  anchoMaximo?: number
  /** Flechas laterales cuando la hoja contiene un visor. */
  alNavegar?: (paso: -1 | 1) => void
  /** El hijo ya administra su desplazamiento vertical (p. ej., FlatList). */
  listaPropia?: boolean
  /** Los paneles de solo lectura necesitan un destino de teclado para poder desplazarse en web. */
  areaLectura?: string
  children: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const [montada, fijarMontada] = useState(visible)
  // Conserva también la cabecera hasta terminar la salida, incluso si el contenido estaba vacío.
  const contenido = useRef(visible ? { children, titulo, accionCabecera } : null)
  useEffect(() => {
    if (visible) contenido.current = { children, titulo, accionCabecera }
  }, [visible, children, titulo, accionCabecera])
  const anterior = useRef(false)
  const y = useSharedValue(height)
  const opacidad = useSharedValue(0)
  useEffect(() => {
    cancelAnimation(y)
    cancelAnimation(opacidad)
    const animar = !reducido && visible !== anterior.current
    anterior.current = visible
    if (visible) fijarMontada(true)
    if (visible && animar) {
      y.value = height
      opacidad.value = 0
    }
    y.value = !animar
      ? visible
        ? 0
        : height
      : visible
        ? withSpring(0, HOJA)
        : withTiming(height, { duration: 200, easing: CURVA.salida })
    opacidad.value = !animar ? (visible ? 1 : 0) : withTiming(visible ? 1 : 0, { duration: 200 })
    const salida =
      !visible && contenido.current !== null
        ? setTimeout(
            () => {
              contenido.current = null
              fijarMontada(false)
            },
            animar ? 200 : 0,
          )
        : undefined
    return () => {
      cancelAnimation(y)
      cancelAnimation(opacidad)
      if (salida !== undefined) clearTimeout(salida)
    }
  }, [visible, reducido, height, y, opacidad])
  const hoja = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }))
  const scrim = useAnimatedStyle(() => ({ opacity: opacidad.value }))
  const panel = visible ? { children, titulo, accionCabecera } : contenido.current
  return (
    <Modal
      testID="hoja-modal"
      {...(Platform.OS === "web" ? { "aria-label": panel?.titulo || "Opciones" } : {})}
      visible={montada}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        if (visible) alCerrar()
      }}
    >
      <KeyboardAvoidingView
        testID="hoja-esquiva-teclado"
        onKeyDown={
          Platform.OS === "web" && alNavegar
            ? (evento) => {
                const e = evento.nativeEvent
                if (
                  evento.defaultPrevented ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.altKey ||
                  e.shiftKey ||
                  !["ArrowLeft", "ArrowRight"].includes(e.key)
                )
                  return
                evento.preventDefault()
                if (!e.repeat) alNavegar(e.key === "ArrowLeft" ? -1 : 1)
              }
            : undefined
        }
        style={s.modal}
        accessibilityViewIsModal
        pointerEvents={visible ? "auto" : "none"}
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.View style={[s.fondo, scrim]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Cerrar hoja"
            onPress={alCerrar}
          />
        </Animated.View>
        <Animated.View
          testID="hoja-contenido"
          style={[
            s.hoja,
            anchoMaximo !== undefined && {
              width: "100%",
              maxWidth: anchoMaximo,
              alignSelf: "center",
            },
            {
              maxHeight: height - insets.top - espacio[20],
              ...(listaPropia && { height: height * 0.94 }),
              paddingBottom: (listaPropia ? espacio[12] : espacio[28]) + insets.bottom,
            },
            hoja,
          ]}
        >
          <View style={s.asa} accessible={false} />
          <View style={s.cabecera}>
            {panel?.titulo ? (
              <Text accessibilityRole="header" style={s.titulo}>
                {panel.titulo}
              </Text>
            ) : (
              <View style={s.flexible} />
            )}
            {panel?.accionCabecera}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              style={s.cerrar}
              onPress={alCerrar}
            >
              <Text aria-hidden style={s.cruz}>
                ×
              </Text>
            </Pressable>
          </View>
          {listaPropia ? (
            panel?.children
          ) : (
            <ScrollView
              testID="hoja-scroll"
              {...(Platform.OS === "web" && areaLectura && visible
                ? { tabIndex: 0 as const, role: "region" as const, "aria-label": areaLectura }
                : {})}
              style={s.scroll}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={cierreAlDesplazar}
            >
              {panel?.children}
            </ScrollView>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    modal: { flex: 1, justifyContent: "flex-end" },
    fondo: { ...StyleSheet.absoluteFill, backgroundColor: tema.scrim },
    hoja: {
      flexShrink: 1,
      borderTopLeftRadius: radio.hoja,
      borderTopRightRadius: radio.hoja,
      borderTopWidth: 1,
      borderColor: tema.bordeDestacado,
      backgroundColor: tema.superficie,
      paddingTop: espacio[12],
      paddingHorizontal: espacio[20],
    },
    scroll: { flexGrow: 0, flexShrink: 1 },
    asa: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: tema.bordeFuerte,
      alignSelf: "center",
    },
    cabecera: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      marginBottom: espacio[12],
    },
    titulo: { ...tipo.titulo, flex: 1, color: tema.texto },
    flexible: { flex: 1 },
    cerrar: {
      width: alto.tactil,
      height: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
    },
    cruz: { color: tema.texto, fontSize: 28, lineHeight: 32 },
  }),
)
