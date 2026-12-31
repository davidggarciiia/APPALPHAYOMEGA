import { useEffect, useRef, useState } from "react"
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native"

import { vibrar } from "../../componentes/botones"
import { Icono } from "../../componentes/iconos"
import { alto, crearEstilos, espacio, radio, useTema } from "../../tema"
import { reloj } from "./modelo"
import { useAhora } from "./use-ahora"

/** Lo justo para dejar el móvil y colocarse antes de que empiece a contar. */
const PREPARACION_SEGUNDOS = 5
const enSegundos = (n: number): string => (n === 1 ? "1 segundo" : `${n} segundos`)

/**
 * Cuenta atrás de una serie por tiempo. Al terminar, o al pararla antes, anota los
 * segundos hechos; registrar la serie sigue siendo decisión de quien entrena.
 */
export function CronometroDeSerie({
  segundos,
  contexto,
  bloqueado,
  empezar,
  anotar,
}: {
  segundos: number
  contexto: string
  bloqueado: boolean
  /** Quien empieza la serie ya no descansa. */
  empezar?: () => void
  anotar: (segundos: number) => void
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [desde, setDesde] = useState<number | null>(null)
  const fin = desde === null ? null : desde + segundos * 1000
  const ahora = useAhora(desde !== null, fin === null ? undefined : new Date(fin).toISOString())
  const preparando = desde !== null && ahora < desde
  const faltan = (hasta: number, maximo: number): number =>
    Math.min(maximo, Math.max(0, Math.ceil((hasta - ahora) / 1000)))
  // El primer pintado usa la hora del último tic, que puede ser vieja: de ahí el máximo.
  const restante =
    desde === null || fin === null
      ? segundos
      : preparando
        ? faltan(desde, PREPARACION_SEGUNDOS)
        : faltan(fin, segundos)
  const alAcabar = useRef(anotar)
  useEffect(() => {
    alAcabar.current = anotar
  })
  const terminado = desde !== null && !preparando && restante === 0
  useEffect(() => {
    if (desde === null) return
    if (terminado) {
      setDesde(null)
      vibrar("aviso")
      AccessibilityInfo.announceForAccessibility(`Tiempo cumplido: ${enSegundos(segundos)}`)
      alAcabar.current(segundos)
    } else if (restante <= 3) vibrar("suave")
  }, [desde, preparando, restante, terminado, segundos])
  const parar = (): void => {
    if (desde === null) return
    const hechos = Math.floor((Date.now() - desde) / 1000)
    setDesde(null)
    if (hechos < 1) return
    alAcabar.current(Math.min(hechos, segundos))
    AccessibilityInfo.announceForAccessibility(`Parado: ${enSegundos(hechos)}`)
  }
  if (desde === null)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Cronometrar ${enSegundos(segundos)} — ${contexto}`}
        accessibilityHint={`Empieza tras ${PREPARACION_SEGUNDOS} segundos para colocarte`}
        accessibilityState={{ disabled: bloqueado }}
        disabled={bloqueado}
        onPress={() => {
          setDesde(Date.now() + PREPARACION_SEGUNDOS * 1000)
          empezar?.()
        }}
        style={({ pressed }) => [s.boton, (pressed || bloqueado) && s.apagado]}
      >
        <Icono nombre="reloj" color={tema.acento} tamano={18} />
        <Text style={s.texto}>Cronometrar {reloj(segundos)}</Text>
      </Pressable>
    )
  return (
    <View style={s.marcha}>
      <View style={s.medida}>
        <Text style={s.rotulo}>{preparando ? "Prepárate" : "En marcha"}</Text>
        <Text
          style={s.cuenta}
          accessibilityRole="timer"
          accessibilityLabel={
            preparando
              ? `Empieza en ${enSegundos(restante)}`
              : `${restante === 1 ? "Queda" : "Quedan"} ${enSegundos(restante)}`
          }
        >
          {preparando ? restante : reloj(restante)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={preparando ? "Cancelar el cronómetro" : "Parar y anotar el tiempo"}
        onPress={parar}
        style={({ pressed }) => [s.parar, pressed && s.apagado]}
      >
        <Text style={s.texto}>{preparando ? "Cancelar" : "Parar"}</Text>
      </Pressable>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    boton: {
      alignSelf: "center",
      minHeight: alto.tactil,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[8],
      paddingHorizontal: espacio[16],
      borderRadius: radio.pastilla,
      backgroundColor: tema.acentoSuave,
    },
    marcha: {
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingHorizontal: espacio[16],
      paddingVertical: espacio[8],
      borderRadius: radio.campo,
      backgroundColor: tema.barraAjuste,
    },
    medida: { flex: 1 },
    rotulo: { ...tipo.secundario, color: tema.textoTenue },
    cuenta: {
      ...tipo.cifras,
      color: tema.acento,
      fontFamily: tema.fuentePortada,
      fontSize: 32,
      lineHeight: 40,
    },
    parar: {
      minHeight: alto.tactil,
      minWidth: 88,
      paddingHorizontal: espacio[16],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.pastilla,
      backgroundColor: tema.superficieAlta,
    },
    texto: { fontFamily: tema.fuenteSemi, color: tema.acento, fontSize: 15 },
    apagado: { opacity: 0.6 },
  }),
)
