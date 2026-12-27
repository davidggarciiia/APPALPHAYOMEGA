import { useEffect, useRef, type ReactNode, type ComponentPropsWithRef } from "react"
import {
  Platform,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated"

import { alto, crearEstilos, useTema } from "../tema"
import { ENTRADA, SALIDA, useMovimientoReducido } from "./movimiento"

const PressableAnimado = Animated.createAnimatedComponent(Pressable)

type Propiedades = Omit<ComponentPropsWithRef<typeof Pressable>, "children" | "style"> & {
  children: ReactNode
  style?: StyleProp<ViewStyle>
}

/** Los gestos, nombres accesibles y superficies mínimas coinciden en ambas plataformas. */
export function Pulsable({
  accessibilityRole = "button",
  accessibilityState,
  disabled,
  ...props
}: Propiedades): React.JSX.Element {
  const desactivado = disabled === true || accessibilityState?.disabled === true
  const base = {
    ...props,
    accessibilityRole,
    accessibilityState: { ...accessibilityState, disabled: desactivado },
    disabled: desactivado,
  }
  if (Platform.OS === "web") {
    return (
      <RespuestaWeb {...estadoWeb(props.role ?? accessibilityRole, accessibilityState)} {...base} />
    )
  }
  return <RespuestaNativa {...base} />
}

/** React Native Web filtra accessibilityState. Traducir también false evita
 * opciones sin estado y conserva el valor durante un cambio de selección. */
export function estadoWeb(
  rol: PressableProps["role"] | PressableProps["accessibilityRole"],
  estado: PressableProps["accessibilityState"],
): Pick<PressableProps, "aria-busy" | "aria-expanded" | "aria-selected" | "aria-checked"> & {
  "aria-pressed"?: boolean
} {
  const { checked, busy, expanded, selected } = estado ?? {}
  return {
    ...(checked !== undefined && { "aria-checked": checked }),
    ...(expanded !== undefined && { "aria-expanded": expanded }),
    ...(busy !== undefined && { "aria-busy": busy }),
    ...(rol === "button" && typeof selected === "boolean" && { "aria-pressed": selected }),
    ...(rol === "tab" && typeof selected === "boolean" && { "aria-selected": selected }),
  }
}

// En web el navegador interpola la escala. Mantener el contorno dentro de la
// tarjeta respeta las esquinas de cada fila y deja el foco del teclado visible.
function RespuestaWeb({
  style,
  children,
  accessibilityRole,
  ...props
}: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const reducido = useMovimientoReducido()
  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      style={({ pressed }) => {
        const activa = pressed && !props.disabled
        const respuesta = {
          transform: [{ scale: activa && !reducido ? 0.985 : 1 }],
          transitionProperty: reducido || props.disabled ? "none" : "transform, box-shadow",
          transitionDuration: reducido || props.disabled ? "0ms" : activa ? "86ms" : "168ms",
          transitionTimingFunction: activa
            ? "cubic-bezier(.15,0,.2,1)"
            : "cubic-bezier(.2,.8,.2,1.15)",
          ...(activa && { boxShadow: `inset 0 0 0 1.5px ${tema.acento}` }),
        } as ViewStyle
        return [s.area, style, respuesta]
      }}
    >
      {children}
    </Pressable>
  )
}

function RespuestaNativa({
  children,
  style,
  disabled: desactivado,
  onPressIn,
  onPressOut,
  ...props
}: Propiedades): React.JSX.Element {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const presionado = useRef(false)
  const pulso = useSharedValue(0)
  useEffect(() => {
    cancelAnimation(pulso)
    if (desactivado) presionado.current = false
    pulso.value = presionado.current ? 1 : 0
    return () => cancelAnimation(pulso)
  }, [desactivado, reducido, pulso])
  const movimiento = useAnimatedStyle(() => ({
    transform: [{ scale: reducido ? 1 : 1 - 0.015 * pulso.value }],
  }))
  const borde = useAnimatedStyle(() => ({ opacity: pulso.value }))
  const {
    borderRadius = 0,
    borderTopLeftRadius,
    borderTopRightRadius,
    borderBottomLeftRadius,
    borderBottomRightRadius,
  } = StyleSheet.flatten(style) ?? {}
  return (
    <PressableAnimado
      {...props}
      disabled={desactivado}
      style={[s.area, style, movimiento]}
      onPressIn={(evento: GestureResponderEvent) => {
        if (desactivado) return
        presionado.current = true
        pulso.value = reducido ? 1 : withSpring(1, ENTRADA)
        onPressIn?.(evento)
      }}
      onPressOut={(evento: GestureResponderEvent) => {
        presionado.current = false
        pulso.value = reducido || desactivado ? 0 : withSpring(0, SALIDA)
        onPressOut?.(evento)
      }}
    >
      {children}
      <Animated.View
        testID="pulsable-borde"
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[
          s.borde,
          {
            borderRadius,
            borderTopLeftRadius,
            borderTopRightRadius,
            borderBottomLeftRadius,
            borderBottomRightRadius,
          },
          borde,
        ]}
      />
    </PressableAnimado>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    area: { minWidth: alto.tactil, minHeight: alto.tactil },
    borde: { ...StyleSheet.absoluteFill, borderWidth: 1.5, borderColor: tema.acento },
  }),
)
