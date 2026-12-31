import { useCallback, useEffect, useRef, useState } from "react"
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native"

import logo from "../../assets/video/logo-carga.png"
import { tema } from "../tema"
import { Icono } from "./iconos"
import { useEstadoMovimiento } from "./movimiento"
import type { ModoInicio } from "./preferencia-inicio"
import { ReproductorIntroduccion } from "./reproductor-introduccion"

const DURACION_MS = 8400
const MARGEN_MS = 300
const ARRANQUE_MS = 1500
const FUNDIDO_MS = 280
const BREVE_MS = 180

type Props = {
  lista: boolean
  modo?: ModoInicio | null
  alLiberar?: () => void
}

/** La sesión y las fuentes se preparan en paralelo. No hay un tiempo mínimo
 * de exposición del logo en modo rápido ni con movimiento reducido. */
export function PantallaDeCarga({
  lista,
  modo = "completo",
  alLiberar,
}: Props): React.JSX.Element | null {
  const { reducido, listo } = useEstadoMovimiento()
  const [enfocado, setEnfocado] = useState(false)
  const [empezo, setEmpezo] = useState(false)
  const [terminada, setTerminada] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  const [cerrada, setCerrada] = useState(false)
  const liberada = useRef(false)
  const opacidad = useRef(new Animated.Value(1)).current
  const terminar = useCallback(() => setTerminada(true), [])
  const alEmpezar = useCallback(() => setEmpezo(true), [])
  const reproducir = modo === "completo" && listo && !reducido && !terminada

  useEffect(() => {
    if (terminada) return
    if (listo && (reducido || modo === "rapido")) {
      terminar()
      return
    }
    // El sistema puede dejar sin resolver el ajuste de accesibilidad. Ante la
    // duda, pasamos a la app estática sin montar el reproductor.
    const ms = !reproducir ? 340 : empezo ? DURACION_MS + MARGEN_MS : ARRANQUE_MS
    const id = setTimeout(terminar, ms)
    return () => clearTimeout(id)
  }, [terminada, listo, reducido, modo, reproducir, empezo, terminar])

  useEffect(() => {
    if (!lista || !terminada || liberada.current) return
    liberada.current = true
    setCerrando(true)
    alLiberar?.()
  }, [lista, terminada, alLiberar])

  useEffect(() => {
    if (!cerrando || cerrada) return
    if (reducido) {
      setCerrada(true)
      return
    }
    const duration = modo === "rapido" ? BREVE_MS : FUNDIDO_MS
    const fundido = Animated.timing(opacidad, {
      toValue: 0,
      duration,
      useNativeDriver: Platform.OS !== "web",
    })
    // Si el sistema interrumpe el fundido, la vista no puede quedar encima.
    const limite = setTimeout(() => setCerrada(true), duration + 120)
    fundido.start(({ finished }) => {
      if (finished) setCerrada(true)
    })
    return () => {
      clearTimeout(limite)
      fundido.stop()
    }
  }, [cerrando, cerrada, opacidad, reducido, modo])

  if (cerrada) return null

  return (
    <Animated.View
      testID="pantalla-de-carga"
      accessibilityViewIsModal={!cerrando}
      style={[
        StyleSheet.absoluteFill,
        estilos.cubierta,
        { opacity: opacidad, pointerEvents: cerrando ? "none" : "auto" },
      ]}
    >
      <View
        style={StyleSheet.absoluteFill}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Alpha & Omega Training, cargando"
      >
        <View style={estilos.marco}>
          <Image source={logo} style={estilos.llena} resizeMode="contain" accessible={false} />
          {reproducir && <ReproductorIntroduccion alEmpezar={alEmpezar} alTerminar={terminar} />}
        </View>
        {terminada &&
          !lista &&
          (reducido ? (
            <Text style={[estilos.indicador, estilos.textoPista]} aria-hidden>
              Cargando…
            </Text>
          ) : (
            <ActivityIndicator
              testID="indicador-de-carga"
              color={tema.acento}
              style={estilos.indicador}
            />
          ))}
      </View>
      {reproducir && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={terminar}
          onFocus={() => setEnfocado(true)}
          onBlur={() => setEnfocado(false)}
          accessibilityRole="button"
          accessibilityLabel="Saltar introducción"
          accessibilityHint="Toca para saltar la introducción"
        >
          {({ pressed }) => (
            <View style={estilos.pista} pointerEvents="none">
              <View style={[estilos.saltar, (enfocado || pressed) && estilos.activa]}>
                <Text style={estilos.textoPista} importantForAccessibility="no" aria-hidden>
                  Saltar introducción
                </Text>
                <Icono nombre="adelante" color={tema.acento} tamano={16} />
              </View>
            </View>
          )}
        </Pressable>
      )}
    </Animated.View>
  )
}

const estilos = StyleSheet.create({
  // El borde opaco de logo-carga.png es RGB 14, 13, 11. Este fondo evita un recuadro al ajustar la imagen.
  cubierta: { backgroundColor: "#0E0D0B", zIndex: 1000 },
  // Las proporciones del vídeo: en pantallas anchas el logo fijo mide lo mismo y queda debajo.
  marco: { height: "100%", maxWidth: "100%", aspectRatio: 780 / 1688, alignSelf: "center" },
  // Con absoluteFill a secas, la imagen y el vídeo conservan su tamaño propio en web.
  llena: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  indicador: { position: "absolute", bottom: 72, alignSelf: "center" },
  pista: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 40 },
  saltar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    maxWidth: "90%",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: tema.superficie,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: tema.borde,
  },
  activa: { borderColor: tema.acento, backgroundColor: tema.superficieAlta },
  textoPista: {
    flexShrink: 1,
    color: tema.textoSecundario,
    fontFamily: tema.fuenteSemi,
    fontSize: 14,
  },
})
