import Svg, { Path } from "react-native-svg"
import * as Haptics from "expo-haptics"
import { useEffect, useRef, useState } from "react"
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated"

import { crearEstilos, marca, useTema } from "../tema"
import { OroDeMarca } from "./marca"
import { ANGULO, ENTRADA, SALIDA, useDestello, useMovimientoReducido } from "./movimiento"

const MANTENER_MS = 900
type Variante = "principal" | "secundario" | "destructivo"

const useVariantes = crearEstilos(
  ({
    tema,
  }): Record<
    Variante,
    {
      raiz: ViewStyle
      alto: number
      relleno: string
      trazo?: string
      texto: string
      pulsadoTrazo: string
      pulsadoRelleno?: string
      barra?: string
    }
  > => ({
    principal: {
      raiz: { marginTop: 24 },
      alto: 52,
      relleno: tema.boton,
      texto: tema.sobreAcento,
      pulsadoTrazo: tema.sobreAcento,
    },
    secundario: {
      raiz: { marginTop: 12, maxWidth: "100%", flexShrink: 1 },
      alto: 48,
      relleno: tema.superficieAlta,
      trazo: tema.bordeFuerte,
      texto: tema.texto,
      pulsadoTrazo: tema.acento,
    },
    destructivo: {
      raiz: { marginTop: 12 },
      alto: 48,
      relleno: "rgba(224,106,95,.08)",
      trazo: tema.error,
      texto: tema.error,
      pulsadoTrazo: tema.error,
      pulsadoRelleno: "rgba(224,106,95,.2)",
      barra: "rgba(224,106,95,.5)",
    },
  }),
)

const VIBRACIONES = {
  suave: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  exito: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  aviso: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
}

/**
 * Vibración suave. Los botones la usan al pulsar; la pantalla puede llamarla
 * cuando una operación acaba ("exito" o "error"), porque el botón no sabe cómo
 * terminó. En web no hace nada y sin motor háptico tampoco falla.
 */
export function vibrar(tipo: keyof typeof VIBRACIONES): void {
  if (Platform.OS === "web") return
  VIBRACIONES[tipo]().catch(() => undefined)
}

/** En web el foco por ratón no debe pintar el anillo; el de teclado, sí. */
function esFocoDeTeclado(evento: unknown): boolean {
  const destino = (evento as { target?: { matches?: (selector: string) => boolean } } | undefined)
    ?.target
  return destino?.matches?.(":focus-visible") ?? true
}

/** Valores compartidos y eventos de pulsación, ratón y teclado (sin re-renders). */
function usePulsacion(reducido: boolean, desactivado: boolean) {
  const pulsado = useSharedValue(0)
  const hover = useSharedValue(0)
  const foco = useSharedValue(0)

  useEffect(() => {
    if (reducido) {
      cancelAnimation(pulsado)
      cancelAnimation(hover)
      pulsado.value = pulsado.value > 0 ? 1 : 0
      hover.value = hover.value > 0 ? 1 : 0
    }
    return () => {
      cancelAnimation(pulsado)
      cancelAnimation(hover)
      cancelAnimation(foco)
    }
  }, [reducido, pulsado, hover, foco])

  const entrar = (): void => {
    if (desactivado) return
    pulsado.value = reducido ? 1 : withSpring(1, ENTRADA)
    vibrar("suave")
  }
  const salir = (): void => {
    pulsado.value = reducido ? 0 : withSpring(0, SALIDA)
  }

  // Si el botón se desactiva con el dedo puesto, `onPressOut` puede no llegar.
  useEffect(() => {
    if (desactivado) {
      pulsado.value = reducido ? 0 : withSpring(0, SALIDA)
      hover.value = 0
    }
  }, [desactivado, reducido, pulsado, hover])

  return {
    pulsado,
    hover,
    foco,
    entrar,
    salir,
    eventos: {
      onHoverIn: () => {
        if (!desactivado) hover.value = reducido ? 1 : withTiming(1, { duration: 120 })
      },
      onHoverOut: () => {
        hover.value = reducido ? 0 : withTiming(0, { duration: 160 })
      },
      onFocus: (evento: unknown) => {
        if (esFocoDeTeclado(evento)) foco.value = 1
      },
      onBlur: () => {
        foco.value = 0
      },
    },
  }
}

/** Tres bloques que se encienden en ola; con movimiento reducido quedan fijos. */
function Puntos({ color, animar }: { color: string; animar: boolean }): React.JSX.Element {
  const estilos = useEstilos()
  const fase = useSharedValue(0)
  useEffect(() => {
    if (animar) fase.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1)
    else fase.value = 0
    return () => cancelAnimation(fase)
  }, [animar, fase])
  return (
    <View
      style={estilos.puntos}
      testID="boton-puntos"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {[0, 1, 2].map((k) => (
        <Punto key={k} k={k} fase={fase} color={color} animar={animar} />
      ))}
    </View>
  )
}

function Punto({
  k,
  fase,
  color,
  animar,
}: {
  k: number
  fase: SharedValue<number>
  color: string
  animar: boolean
}): React.JSX.Element {
  const estilos = useEstilos()
  const animado = useAnimatedStyle(() => ({
    opacity: animar ? 1 - 0.75 * ((fase.value - k / 3 + 1) % 1) : 0.85,
  }))
  return <Animated.View style={[estilos.punto, { backgroundColor: color }, animado]} />
}

type PropiedadesBoton = {
  acabado?: "metal" | "marfil"
  flecha?: boolean
  texto: string
  onPress: () => void
  ocupado?: boolean
  etiquetaAccesible?: string
  deshabilitado?: boolean
  /** Sin el margen superior propio: para varios botones en fila, que si no se desalinean. */
  sinMargen?: boolean
  /** Accesos en fila: conserva el área táctil y deja espacio al texto. */
  compacto?: boolean
}

export function BotonPrincipal(props: PropiedadesBoton): React.JSX.Element {
  return <Boton {...props} variante="principal" />
}

/**
 * Acción secundaria: cancelar, volver, reenviar.
 *
 * Cuando todos los botones de una pantalla se ven igual, el que da de baja a
 * alguien se pulsa por error tarde o temprano.
 */
export function BotonSecundario(props: PropiedadesBoton): React.JSX.Element {
  return <Boton {...props} variante="secundario" />
}

/**
 * Acción con consecuencias, identificada por su texto y separada de guardar.
 *
 * `mantenerParaConfirmar` (opt-in) sustituye el toque por mantener pulsado hasta
 * llenar una barra. Con lector de pantalla, la acción "activar" confirma directo:
 * el doble toque ya es deliberado.
 */
export function BotonDestructivo(
  props: PropiedadesBoton & { mantenerParaConfirmar?: boolean },
): React.JSX.Element {
  return <Boton {...props} variante="destructivo" />
}

function Boton({
  acabado,
  flecha = false,
  variante,
  texto,
  etiquetaAccesible = texto,
  onPress,
  ocupado = false,
  deshabilitado = false,
  sinMargen = false,
  compacto = false,
  mantenerParaConfirmar = false,
}: PropiedadesBoton & { variante: Variante; mantenerParaConfirmar?: boolean }): React.JSX.Element {
  const { tema } = useTema()
  const estilos = useEstilos()
  const v = useVariantes()[variante]
  const radio = variante === "principal" ? 999 : 12
  const desactivado = ocupado || deshabilitado
  const reducido = useMovimientoReducido()
  const [medido, setMedido] = useState(false)
  const ancho = useSharedValue(0)
  const avance = useSharedValue(0)
  const confirmacion = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { estilo: brillo, disparar } = useDestello(ancho)
  const { pulsado, hover, foco, entrar, salir, eventos } = usePulsacion(reducido, desactivado)
  const conDestello = variante === "principal" && !reducido
  const k = reducido ? 0 : 1
  const destellar = useRef<(() => void) | undefined>(undefined)
  destellar.current = conDestello && !desactivado ? disparar : undefined

  useEffect(() => {
    const inicio = setTimeout(() => destellar.current?.(), 600)
    return () => clearTimeout(inicio)
  }, [])

  useEffect(() => {
    if (reducido || desactivado) {
      cancelAnimation(avance)
      avance.value = 0
      clearTimeout(confirmacion.current)
    }
    return () => {
      cancelAnimation(avance)
      clearTimeout(confirmacion.current)
    }
  }, [desactivado, reducido, avance])

  const cuerpo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - Math.min(0.035, 5 / Math.max(1, ancho.value)) * k * pulsado.value }],
  }))
  const borde = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(pulsado.value, 0.55 * hover.value)),
  }))
  const anillo = useAnimatedStyle(() => ({ opacity: foco.value }))
  const barra = useAnimatedStyle(() => ({ transform: [{ scaleX: avance.value }] }))

  const alEntrar = (): void => {
    if (desactivado) return
    entrar()
    if (conDestello) disparar()
    if (mantenerParaConfirmar) {
      if (reducido)
        confirmacion.current = setTimeout(() => {
          avance.value = 1
        }, MANTENER_MS)
      else avance.value = withTiming(1, { duration: MANTENER_MS, easing: Easing.linear })
    }
  }
  const alSalir = (): void => {
    salir()
    clearTimeout(confirmacion.current)
    if (mantenerParaConfirmar) avance.value = reducido ? 0 : withTiming(0, { duration: 160 })
  }
  // El destello usa el ancho real sin guardar cada cambio de tamaño en React.
  const medir = (evento: LayoutChangeEvent): void => {
    ancho.value = evento.nativeEvent.layout.width
    if (!medido) setMedido(true)
  }

  return (
    <Pressable
      style={[
        v.raiz,
        sinMargen && estilos.sinMargen,
        Platform.OS === "web" && estilos.sinContornoWeb,
      ]}
      onPress={mantenerParaConfirmar ? undefined : onPress}
      onLongPress={
        mantenerParaConfirmar
          ? () => {
              vibrar("aviso")
              onPress()
            }
          : undefined
      }
      delayLongPress={MANTENER_MS}
      onPressIn={alEntrar}
      onPressOut={alSalir}
      {...eventos}
      disabled={desactivado}
      accessibilityRole="button"
      // El nombre accesible no cambia mientras se envía.
      accessibilityLabel={etiquetaAccesible}
      accessibilityState={{ disabled: desactivado, busy: ocupado }}
      aria-busy={ocupado}
      accessibilityHint={mantenerParaConfirmar ? "Mantén pulsado para confirmar" : undefined}
      accessibilityActions={
        mantenerParaConfirmar ? [{ name: "activate", label: etiquetaAccesible }] : undefined
      }
      onAccessibilityAction={
        mantenerParaConfirmar
          ? (evento) => {
              if (evento.nativeEvent.actionName === "activate") onPress()
            }
          : undefined
      }
    >
      <Animated.View
        onLayout={medir}
        style={[
          estilos.cuerpo,
          { minHeight: v.alto },
          compacto && estilos.compacto,
          {
            backgroundColor: acabado === "marfil" ? marca.marfil : v.relleno,
            borderRadius: radio,
            borderWidth: v.trazo ? 1 : 0,
            borderColor: v.trazo,
          },
          deshabilitado && !ocupado && estilos.deshabilitado,
          cuerpo,
        ]}
      >
        {variante === "principal" && acabado === "metal" && (
          <View pointerEvents="none" aria-hidden style={estilos.recorte}>
            <OroDeMarca />
          </View>
        )}
        {medido && mantenerParaConfirmar && (
          <Animated.View
            style={[estilos.barra, { backgroundColor: v.barra, borderRadius: 12 }, barra]}
            testID="boton-barra"
            pointerEvents="none"
          />
        )}
        {medido && (
          <Animated.View
            style={[
              estilos.capa,
              {
                borderRadius: radio,
                borderWidth: 2,
                borderColor: v.pulsadoTrazo,
                backgroundColor: v.pulsadoRelleno,
              },
              borde,
            ]}
            testID="boton-borde"
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          />
        )}
        {medido && Platform.OS === "web" && (
          <Animated.View
            style={[estilos.anillo, { borderColor: tema.texto, borderRadius: radio + 4 }, anillo]}
            testID="boton-anillo"
            pointerEvents="none"
            accessible={false}
          />
        )}
        {conDestello && (
          <View
            style={estilos.recorte}
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            <Animated.View style={[estilos.brillo, brillo]} testID="boton-brillo" />
          </View>
        )}
        <Text
          style={[
            estilos.titulo,
            variante === "principal" && estilos.principal,
            flecha && estilos.conFlecha,
            flecha && acabado === "marfil" && estilos.flechaEnFoto,
            compacto && estilos.tituloCompacto,
            { color: v.texto },
            ocupado && estilos.oculto,
          ]}
        >
          {texto}
        </Text>
        {flecha && !ocupado && (
          <View aria-hidden style={estilos.flecha}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Path
                d="M3 12h17m-7-7 7 7-7 7"
                fill="none"
                stroke={v.texto}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          </View>
        )}
        {mantenerParaConfirmar && (
          <Text style={[estilos.pista, { color: v.texto }]}>Mantén pulsado</Text>
        )}
        {ocupado && <Puntos color={v.texto} animar={!reducido} />}
      </Animated.View>
    </Pressable>
  )
}

/**
 * Enlace para volver o cancelar: sin bloque, con un subrayado que crece al
 * pulsar, pasar el ratón o enfocar con teclado.
 */
export function BotonEnlace({
  texto,
  onPress,
  etiquetaAccesible = texto,
  ocupado = false,
  deshabilitado = false,
}: PropiedadesBoton): React.JSX.Element {
  const estilos = useEstilos()
  const desactivado = ocupado || deshabilitado
  const reducido = useMovimientoReducido()
  const { pulsado, hover, foco, entrar, salir, eventos } = usePulsacion(reducido, desactivado)
  const subrayado = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.min(1, Math.max(pulsado.value, hover.value, foco.value)) }],
  }))
  return (
    <Pressable
      style={[estilos.enlace, Platform.OS === "web" && estilos.sinContornoWeb]}
      onPress={onPress}
      onPressIn={entrar}
      onPressOut={salir}
      {...eventos}
      disabled={desactivado}
      accessibilityRole="button"
      accessibilityLabel={etiquetaAccesible}
      accessibilityState={{ disabled: desactivado, busy: ocupado }}
      aria-busy={ocupado}
    >
      <View style={deshabilitado && !ocupado ? estilos.deshabilitado : undefined}>
        <Text style={estilos.textoEnlace}>{texto}</Text>
        <Animated.View
          style={[estilos.subrayado, subrayado]}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
        />
      </View>
    </Pressable>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    flecha: { position: "absolute", right: 20 },
    cuerpo: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      justifyContent: "center",
      alignItems: "center",
    },
    deshabilitado: { opacity: 0.45 },
    capa: { ...StyleSheet.absoluteFill },
    barra: {
      position: "absolute",
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
      overflow: "hidden",
      transformOrigin: "0% 50%",
    },
    anillo: {
      position: "absolute",
      top: -4,
      bottom: -4,
      left: -4,
      right: -4,
      borderWidth: 2,
    },
    recorte: { ...StyleSheet.absoluteFill, borderRadius: 999, overflow: "hidden" },
    brillo: {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: 34,
      backgroundColor: tema.acentoClaro,
      opacity: 0.28,
    },
    titulo: {
      fontFamily: tema.fuenteTitulo,
      fontSize: 17,
      lineHeight: 24,
      letterSpacing: -0.3,
      textAlign: "center",
    },
    flechaEnFoto: { paddingLeft: 0, paddingRight: 36 },
    conFlecha: { paddingHorizontal: 24 },
    principal: { fontFamily: tema.fuenteDeporte, fontSize: 19, lineHeight: 24, letterSpacing: 0.1 },
    pista: {
      fontFamily: tema.fuenteSemi,
      fontSize: 11,
      letterSpacing: 1.4,
      marginTop: 2,
      textAlign: "center",
    },
    oculto: { opacity: 0 },
    puntos: {
      ...StyleSheet.absoluteFill,
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 7,
    },
    punto: { width: 8, height: 8, transform: [{ skewX: `-${ANGULO}deg` }] },
    sinContornoWeb: { outlineColor: "transparent" },
    sinMargen: { marginTop: 0 },
    compacto: { minHeight: 52, paddingHorizontal: 12 },
    tituloCompacto: { fontSize: 14, lineHeight: 20, letterSpacing: 0.4 },
    enlace: {
      alignSelf: "center",
      marginTop: 8,
      minWidth: 48,
      minHeight: 48,
      paddingHorizontal: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    textoEnlace: {
      color: tema.texto,
      fontFamily: tema.fuenteSemi,
      fontSize: 15,
      letterSpacing: 0,
      textAlign: "center",
    },
    subrayado: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: -4,
      height: 1,
      backgroundColor: tema.acento,
      transformOrigin: "50% 50%",
    },
  }),
)
