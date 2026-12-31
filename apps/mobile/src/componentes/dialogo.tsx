import { useEffect, useMemo, useRef, type ReactNode } from "react"
import {
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import { Modal } from "./modal"
import { SafeAreaView } from "react-native-safe-area-context"
import Animated, {
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

import { espacio, radio, crearEstilos } from "../tema"
import { BotonEnlace, BotonDestructivo, BotonPrincipal, BotonSecundario } from "./botones"
import { CURVA, useMovimientoReducido } from "./movimiento"

function Tirador({
  ocupado,
  cancelar,
  distancia,
}: {
  ocupado: boolean
  cancelar: () => void
  distancia: SharedValue<number>
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const estado = useRef({ ocupado, cancelar, reducido })
  useEffect(() => {
    estado.current = { ocupado, cancelar, reducido }
  }, [ocupado, cancelar, reducido])
  const gesto = useMemo(() => {
    const volver = () => {
      distancia.value = estado.current.reducido
        ? 0
        : withTiming(0, { duration: 160, easing: CURVA.entrada })
    }
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !estado.current.ocupado,
      onPanResponderMove: (_, { dy }) => {
        if (!estado.current.ocupado && !estado.current.reducido) distancia.value = Math.max(0, dy)
      },
      onPanResponderRelease: (_, { dy, dx }) => {
        if (dy >= 72 && dy > Math.abs(dx) && !estado.current.ocupado) estado.current.cancelar()
        volver()
      },
      onPanResponderTerminate: volver,
    })
  }, [distancia])
  return (
    <View {...gesto.panHandlers} testID="tirador-registro" aria-hidden style={s.tirador}>
      <View style={s.asa} />
    </View>
  )
}

/**
 * La operación ocupada también bloquea la salida por Android. El contenido se
 * desplaza si no cabe (teclado abierto, letra grande o muchos campos); si cabe,
 * el diálogo se ve igual que antes.
 */
export function Dialogo({
  visible,
  titulo,
  texto,
  confirmar,
  cancelar,
  alConfirmar,
  alCancelar,
  hoja = false,
  peligro = false,
  descarte = false,
  ocupado = false,
  incompleto = false,
  children,
}: {
  visible: boolean
  titulo: string
  texto: string
  confirmar: string
  cancelar: string
  alConfirmar: () => void
  alCancelar: () => void
  hoja?: boolean
  peligro?: boolean
  /** Al poder perder cambios, continuar la edición es la acción inicial y destacada. */
  descarte?: boolean
  ocupado?: boolean
  /** Falta elegir algo en el contenido antes de poder confirmar. */
  incompleto?: boolean
  children?: ReactNode
}): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const { width } = useWindowDimensions()
  const desdeAbajo = hoja && width < 600
  const apertura = useSharedValue(0)
  const fondo = useSharedValue(0)
  const distancia = useSharedValue(0)
  useEffect(() => {
    distancia.value = 0
  }, [desdeAbajo, visible, ocupado, reducido, distancia])
  const anteriorVisible = useRef(false)
  useEffect(() => {
    cancelAnimation(apertura)
    cancelAnimation(fondo)
    const animar = visible && !reducido && !anteriorVisible.current
    anteriorVisible.current = visible
    if (animar) {
      apertura.value = 0
      fondo.value = 0
    }
    apertura.value = !animar
      ? visible
        ? 1
        : 0
      : withTiming(1, { duration: 180, easing: CURVA.entrada })
    fondo.value = !animar ? (visible ? 1 : 0) : withTiming(1, { duration: 160 })
    return () => {
      cancelAnimation(apertura)
      cancelAnimation(fondo)
    }
  }, [visible, reducido, apertura, fondo])
  const cuerpo = useAnimatedStyle(() => ({
    opacity: apertura.value,
    transform: desdeAbajo
      ? [{ translateY: reducido ? 0 : (1 - apertura.value) * 56 + distancia.value }]
      : [{ scale: reducido ? 1 : 0.96 + 0.04 * apertura.value }],
  }))
  const scrim = useAnimatedStyle(() => ({ opacity: fondo.value }))
  const Confirmar = peligro || descarte ? BotonDestructivo : BotonPrincipal
  return (
    <Modal
      testID="dialogo-modal"
      {...(Platform.OS === "web" ? { "aria-label": titulo } : {})}
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={ocupado ? () => undefined : alCancelar}
    >
      <Animated.View pointerEvents="none" style={[s.scrim, scrim]} />
      <KeyboardAvoidingView
        testID="dialogo-esquiva-teclado"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[s.velo, desdeAbajo && s.inferior]}
      >
        <Animated.View accessibilityViewIsModal style={[s.dialogo, desdeAbajo && s.hoja, cuerpo]}>
          {desdeAbajo && <Tirador ocupado={ocupado} cancelar={alCancelar} distancia={distancia} />}
          <ScrollView
            testID="dialogo-desplazable"
            style={s.desplazable}
            contentContainerStyle={s.contenido}
            keyboardShouldPersistTaps="handled"
          >
            <Text accessibilityRole="header" style={s.titulo}>
              {titulo}
            </Text>
            <Text style={s.texto}>{texto}</Text>
            {children}
            {descarte && (
              <BotonPrincipal
                texto={cancelar}
                onPress={alCancelar}
                deshabilitado={ocupado}
                sinMargen
              />
            )}
            <Confirmar
              texto={confirmar}
              onPress={alConfirmar}
              ocupado={ocupado}
              deshabilitado={incompleto}
              sinMargen
            />
            {descarte ? null : desdeAbajo ? (
              <BotonEnlace texto={cancelar} onPress={alCancelar} deshabilitado={ocupado} />
            ) : (
              <BotonSecundario
                texto={cancelar}
                onPress={alCancelar}
                deshabilitado={ocupado}
                sinMargen
              />
            )}
          </ScrollView>
          {desdeAbajo && <SafeAreaView edges={["bottom"]} />}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: tema.scrim },
    velo: { flex: 1, justifyContent: "center", padding: espacio[20] },
    dialogo: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      paddingTop: 22,
      paddingHorizontal: espacio[20],
      paddingBottom: espacio[16],
      width: "100%",
      maxWidth: 520,
      maxHeight: "100%",
      alignSelf: "center",
    },
    inferior: { justifyContent: "flex-end", padding: 0, paddingTop: 40 },
    hoja: {
      borderRadius: radio.hoja,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      paddingTop: 0,
      maxWidth: "100%",
    },
    tirador: {
      alignSelf: "center",
      width: 132,
      height: 44,
      justifyContent: "center",
      ...(Platform.OS === "web" && { touchAction: "none" as const }),
    },
    asa: {
      width: 44,
      height: 4,
      backgroundColor: tema.bordeFuerte,
      borderRadius: 2,
      alignSelf: "center",
      marginBottom: 6,
    },
    desplazable: { flexGrow: 0 },
    contenido: { gap: espacio[12] },
    titulo: {
      color: tema.texto,
      fontFamily: tema.fuenteTitulo,
      fontSize: 24,
      lineHeight: 28,
      letterSpacing: -0.8,
    },
    texto: { ...tipo.cuerpo, color: tema.textoTenue },
  }),
)
