import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"

import { CURVA, DURACION, RAYO, useMovimientoReducido } from "./movimiento"

const ESCALON = 40
const ULTIMO = 7
const Tanda = createContext<(() => boolean) | null>(null)

/**
 * Las piezas de una lista entran juntas una sola vez. Las filas que se montan al
 * desplazarse, filtrar o cargar más aparecen quietas.
 */
export function TandaInicial({ children }: { children: ReactNode }): React.JSX.Element {
  const inicio = useRef<number | null>(null)
  const abierta = useCallback(() => {
    inicio.current ??= Date.now()
    return Date.now() - inicio.current < 400
  }, [])
  return <Tanda.Provider value={abierta}>{children}</Tanda.Provider>
}

/** Se decide al montar: después, ni un cambio de datos ni de preferencias repite la entrada. */
export function useEntraEnTanda(): boolean {
  const reducido = useMovimientoReducido()
  const abierta = useContext(Tanda)
  const [entra, detener] = useState(() => !reducido && (abierta?.() ?? true))
  if (entra && reducido) detener(false)
  return entra
}

type Modo = "cae" | "crece" | "empuja"
const TIEMPO: Record<Modo, number> = { cae: 260, crece: DURACION.lento, empuja: DURACION.normal }
const EMPUJE = 32

type Propiedades = {
  /** Puesto en la tanda. Del octavo en adelante entran a la vez; con `Infinity`, sin moverse. */
  orden?: number
  style?: StyleProp<ViewStyle>
  testID?: string
  children?: ReactNode
}

function PiezaNativa({
  modo,
  orden = 0,
  entra,
  ...props
}: Propiedades & { modo: Modo; entra: boolean }): React.JSX.Element {
  const avance = useSharedValue(entra ? 0 : 1)
  useEffect(() => {
    avance.value = entra
      ? withDelay(orden * ESCALON, withTiming(1, { duration: TIEMPO[modo], easing: CURVA.entrada }))
      : 1
    return () => cancelAnimation(avance)
    // El puesto solo cuenta en la primera entrada: reordenar una lista no la repite.
  }, [avance, entra, modo])
  const estilo = useAnimatedStyle(() => {
    const resto = 1 - avance.value
    if (modo === "crece") return { transform: [{ scaleX: avance.value }] }
    if (modo === "empuja")
      return { opacity: avance.value, transform: [{ translateX: EMPUJE * resto }] }
    return {
      opacity: avance.value,
      transform: [{ translateX: RAYO.x * resto }, { translateY: RAYO.y * resto }],
    }
  })
  return <Animated.View {...props} style={[StyleSheet.flatten(props.style), estilo]} />
}

function Pieza({ modo, ...props }: Propiedades & { modo: Modo }): React.JSX.Element {
  const { orden: puesto = 0, style, ...resto } = props
  const orden = Math.min(puesto, ULTIMO)
  const enTanda = useEntraEnTanda() && puesto !== Infinity
  // Lo que no entra es una vista corriente: una lista larga no crea un nodo animado por fila.
  const [animada] = useState(enTanda)
  const [asentada, asentar] = useState(false)
  const entra = enTanda && !asentada
  // El navegador repite una animación CSS cada vez que la pantalla deja de estar oculta.
  // Sin retirarla, volver de un detalle haría entrar otra vez toda la lista.
  useEffect(() => {
    if (Platform.OS !== "web" || !enTanda) return
    const id = setTimeout(() => asentar(true), orden * ESCALON + TIEMPO[modo] + 100)
    return () => clearTimeout(id)
  }, [enTanda, modo, orden])
  const origen = modo === "crece" && s.origen
  if (Platform.OS !== "web")
    return animada ? (
      <PiezaNativa {...props} orden={orden} style={[style, origen]} modo={modo} entra={entra} />
    ) : (
      <View {...resto} style={[StyleSheet.flatten(style), origen]} />
    )
  return (
    <View
      {...resto}
      style={[
        style,
        origen,
        entra && s[modo],
        entra && ({ animationDelay: `${orden * ESCALON}ms` } as ViewStyle),
      ]}
    />
  )
}

/** Fila o tarjeta que se asienta en su sitio, escalonada con las demás de su lista. */
export function Cascada(props: Propiedades): React.JSX.Element {
  return <Pieza {...props} modo="cae" />
}

/** Barra que se llena desde la izquierda hasta el ancho que ya tiene su estilo. */
export function Crece(props: Propiedades): React.JSX.Element {
  return <Pieza {...props} modo="crece" />
}

/** Pantalla que se abre encima de otra. Va dentro del fondo, que no se mueve. */
export function Empuje(props: Propiedades): React.JSX.Element {
  return <Pieza {...props} modo="empuja" />
}

const animacionWeb = (modo: Modo, inicio: object, fin: object): ViewStyle =>
  ({
    animationDuration: `${TIEMPO[modo]}ms`,
    animationTimingFunction: "cubic-bezier(.215,.61,.355,1)",
    animationFillMode: "backwards",
    animationKeyframes: [{ "0%": inicio, "100%": fin }],
  }) as ViewStyle

const s = StyleSheet.create({
  origen: { transformOrigin: "0% 50%" },
  cae: animacionWeb(
    "cae",
    { opacity: 0, transform: `translate(${RAYO.x}px, ${RAYO.y}px)` },
    { opacity: 1, transform: "translate(0px, 0px)" },
  ),
  crece: animacionWeb("crece", { transform: "scaleX(0)" }, { transform: "scaleX(1)" }),
  empuja: animacionWeb(
    "empuja",
    { opacity: 0, transform: `translateX(${EMPUJE}px)` },
    { opacity: 1, transform: "translateX(0px)" },
  ),
})
