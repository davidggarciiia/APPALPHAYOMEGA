import { memo, useEffect, useRef, useState } from "react"
import { AccessibilityInfo, Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated"

import { vibrar } from "../../componentes/botones"
import { Icono } from "../../componentes/iconos"
import { Avance } from "../../componentes/avance"
import { useMovimientoReducido } from "../../componentes/movimiento"
import { RecorridoSesion } from "../../componentes/recorrido-sesion"
import { alto, espacio, radio, crearEstilos, useTema } from "../../tema"
import type { EdicionRegistro, EjercicioConDistancia } from "../registro-modelo"
import { cantidadObjetivo } from "../tabla-series"
import { BotonAtras, Enlace } from "./controles"
import { reloj, resumenPrescrito } from "./modelo"
import { DESCANSOS_RAPIDOS, MAXIMO_DESCANSO_LIBRE } from "./tiempo"

/** El reloj puede cambiar cada segundo sin reiniciar este indicador. */
const ProgresoGuiado = memo(function ProgresoGuiado({
  hechas,
  total,
}: {
  hechas: number
  total: number
}) {
  const s = useEstilos()
  return (
    <View
      style={s.progresoGuiado}
      accessible
      pointerEvents="none"
      accessibilityRole="progressbar"
      accessibilityLabel="Progreso de la sesión"
      accessibilityValue={{
        min: 0,
        max: total,
        now: hechas,
        text: `${hechas} de ${total} series realizadas`,
      }}
    >
      <Avance actual={hechas} total={total} />
    </View>
  )
})

/** Cabecera de «Sesión en curso»: salir, cronómetro, terminar y progreso de series. */
export function CabeceraSesion({
  hechas,
  total,
  segundos,
  enPausa = false,
  alternarPausa,
  bloquearPausa = false,
  salir,
  terminar,
  ocupado = false,
  deshabilitado = false,
  demoraProgreso = 0,
  mostrarProgreso = true,
  simple = false,
  etiquetaVolver = "Salir de la sesión",
}: {
  nombre?: string
  hechas: number
  total: number
  /** Segundos desde el inicio; `null` si aún no ha empezado. */
  segundos: number | null
  enPausa?: boolean
  alternarPausa?: (() => void) | undefined
  bloquearPausa?: boolean
  salir?: () => void
  terminar?: () => void
  ocupado?: boolean
  deshabilitado?: boolean
  demoraProgreso?: number
  mostrarProgreso?: boolean
  simple?: boolean
  etiquetaVolver?: string
}): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const minutos = segundos === null ? 0 : Math.floor(segundos / 60)
  const resto = (segundos ?? 0) % 60
  if (simple)
    return (
      <View style={s.barra}>
        <View style={[s.lado, s.izquierda]}>
          {salir && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={etiquetaVolver}
              style={s.pausa}
              onPress={salir}
            >
              <Icono nombre="atras" color={tema.texto} tamano={23} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            (enPausa ? "Reanudar entrenamiento" : "Pausar entrenamiento") +
            ", " +
            reloj(segundos ?? 0)
          }
          disabled={bloquearPausa || !alternarPausa}
          accessibilityState={{ disabled: bloquearPausa || !alternarPausa }}
          onPress={alternarPausa}
          style={s.relojSimple}
        >
          <Icono nombre={enPausa ? "reproducir" : "pausa"} color={tema.acento} tamano={18} />
          <Text style={s.tiempoSimple} accessibilityRole="timer" numberOfLines={1}>
            {reloj(segundos ?? 0)}
          </Text>
        </Pressable>
        <View style={[s.lado, s.derecha]}>
          {terminar && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Terminar"
              onPress={terminar}
              accessibilityState={{ disabled: ocupado || deshabilitado, busy: ocupado }}
              disabled={ocupado || deshabilitado}
              style={[s.terminar, (ocupado || deshabilitado) && s.inactiva]}
            >
              <Text style={s.terminarSimple}>Terminar</Text>
            </Pressable>
          )}
        </View>
        {mostrarProgreso && total > 0 && <ProgresoGuiado hechas={hechas} total={total} />}
      </View>
    )
  return (
    <View style={s.cabecera}>
      <View style={s.barra}>
        <View style={[s.lado, s.izquierda]}>
          {salir && <BotonAtras etiqueta={etiquetaVolver} onPress={salir} />}
          {alternarPausa && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={enPausa ? "Reanudar entrenamiento" : "Pausar entrenamiento"}
              accessibilityHint={
                enPausa
                  ? "Continúa el cronómetro y permite anotar series"
                  : "El descanso sigue contando durante la pausa"
              }
              accessibilityState={{ disabled: bloquearPausa }}
              disabled={bloquearPausa}
              onPress={alternarPausa}
              style={({ pressed }) => [s.pausa, pressed && s.pulsado, bloquearPausa && s.inactiva]}
            >
              <View style={[s.disco, enPausa && s.reanudar]}>
                <Icono
                  nombre={enPausa ? "reproducir" : "pausa"}
                  color={enPausa ? tema.sobreAcento : tema.acento}
                  tamano={20}
                />
              </View>
            </Pressable>
          )}
        </View>
        <Text
          style={s.reloj}
          accessibilityRole="timer"
          accessibilityLabel={`Tiempo de sesión: ${minutos} ${minutos === 1 ? "minuto" : "minutos"} ${resto} ${resto === 1 ? "segundo" : "segundos"}`}
          numberOfLines={1}
        >
          {reloj(segundos ?? 0)}
        </Text>
        <View style={[s.lado, s.derecha]}>
          {terminar && (
            <Pressable
              style={({ pressed }) => [s.terminar, pressed && s.pulsado]}
              accessibilityRole="button"
              accessibilityLabel="Terminar"
              accessibilityState={{ busy: ocupado, disabled: ocupado || deshabilitado }}
              disabled={ocupado || deshabilitado}
              onPress={terminar}
            >
              <Text style={s.textoTerminar}>Terminar</Text>
            </Pressable>
          )}
        </View>
      </View>
      {mostrarProgreso && <RecorridoSesion hechas={hechas} total={total} demora={demoraProgreso} />}
    </View>
  )
}

/** Franja en el flujo de la lista; el caller persiste los ajustes del descanso. */
export function Descanso({
  restante,
  total,
  saltar,
  ajustar,
  animar = true,
}: {
  restante: number
  total: number
  saltar: () => void
  ajustar: (segundos: -15 | 15) => void
  animar?: boolean
}): React.JSX.Element | null {
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const estatico = reducido || !animar
  const proporcion = total > 0 ? Math.min(1, Math.max(0, restante / total)) : 0
  const avance = useSharedValue(proporcion)
  const pulso = useSharedValue(1)
  const previo = useRef(restante)
  useEffect(() => {
    cancelAnimation(avance)
    avance.value = proporcion
    if (!estatico && restante > 0)
      avance.value = withTiming(0, { duration: restante * 1000, easing: Easing.linear })
    return () => cancelAnimation(avance)
  }, [proporcion, restante, estatico, avance])
  useEffect(() => {
    const cambio = previo.current !== restante
    const termino = previo.current > 0 && restante <= 0
    previo.current = restante
    if (termino) {
      vibrar("aviso")
      // La franja desaparece al llegar a cero: sin aviso, el lector no se entera.
      AccessibilityInfo.announceForAccessibility("Descanso terminado")
    }
    if (cambio && restante > 0 && restante <= 3) vibrar("suave")
    cancelAnimation(pulso)
    pulso.value = 1
    if (cambio && restante > 0 && restante <= 3 && !estatico)
      pulso.value = withSequence(
        withTiming(1.12, { duration: 60 }),
        withTiming(1, { duration: 60 }),
      )
    return () => cancelAnimation(pulso)
  }, [restante, estatico, pulso])
  const relleno = useAnimatedStyle(() => ({ transform: [{ scaleX: avance.value }] }))
  const cuenta = useAnimatedStyle(() => ({ transform: [{ scale: pulso.value }] }))
  if (restante <= 0) return null
  return (
    <View style={s.descanso}>
      <View style={s.medidaDescanso}>
        <Text style={s.rotuloDescanso}>Descanso</Text>
        <Animated.Text
          style={[s.cuenta, cuenta]}
          accessibilityRole="timer"
          accessibilityLabel={
            restante === 1
              ? "Queda 1 segundo de descanso"
              : `Quedan ${restante} segundos de descanso`
          }
        >
          {reloj(restante)}
        </Animated.Text>
      </View>
      <Enlace texto="−15" etiqueta="Restar 15 segundos de descanso" onPress={() => ajustar(-15)} />
      <Enlace texto="+15" etiqueta="Añadir 15 segundos de descanso" onPress={() => ajustar(15)} />
      <Enlace texto="Saltar" etiqueta="Saltar descanso" onPress={saltar} />
      <View style={s.pistaDescanso}>
        <Animated.View style={[s.rellenoDescanso, relleno]} />
      </View>
    </View>
  )
}

/** El plan no fija descanso: se cuenta lo que se lleva y se ofrece ponerle un final. */
export function DescansoLibre({
  transcurrido,
  elegir,
  cerrar,
}: {
  transcurrido: number
  elegir: (segundos: number) => void
  cerrar: () => void
}): React.JSX.Element | null {
  const s = useEstilos()
  if (transcurrido >= MAXIMO_DESCANSO_LIBRE) return null
  return (
    <View style={[s.descanso, s.descansoLibre]}>
      <View style={[s.medidaDescanso, s.medidaLibre]}>
        <Text style={s.rotuloDescanso}>Descanso</Text>
        <Text
          style={s.cuenta}
          accessibilityRole="timer"
          accessibilityLabel={
            transcurrido === 1
              ? "Llevas 1 segundo de descanso"
              : `Llevas ${transcurrido} segundos de descanso`
          }
        >
          {reloj(transcurrido)}
        </Text>
      </View>
      {DESCANSOS_RAPIDOS.filter((segundos) => segundos > transcurrido).map((segundos) => (
        <Enlace
          key={segundos}
          texto={reloj(segundos)}
          etiqueta={`Descansar ${segundos} segundos entre series`}
          onPress={() => elegir(segundos)}
        />
      ))}
      <Enlace texto="Quitar" etiqueta="Quitar la cuenta de descanso" onPress={cerrar} />
    </View>
  )
}

/**
 * Marcar un ejercicio de la lista: sus series quedan hechas con lo escrito o, si
 * no hay nada, con lo prescrito en su unidad. Desmarcar conserva lo escrito.
 */
export function seriesMarcadas(
  ejercicio: EjercicioConDistancia,
  series: EdicionRegistro["series"],
  hecho: boolean,
): EdicionRegistro["series"] {
  const ids = new Map(ejercicio.series.map((p) => [p.id, p]))
  return series.map((s) => {
    const prescrita = ids.get(s.serieId)
    if (!prescrita) return s
    if (!hecho) return { ...s, hecha: false }
    return {
      ...s,
      hecha: true,
      omitida: undefined,
      valor: s.valor || String(cantidadObjetivo(prescrita)),
      peso: s.peso || (prescrita.pesoKg === null ? "" : String(prescrita.pesoKg).replace(".", ",")),
    }
  })
}

/**
 * Calentamiento o final: una lista que se marca de un toque. Marcar un ejercicio
 * da por hechas sus series con lo prescrito.
 */
export function ListaMarcable({
  titulo,
  ejercicios,
  series,
  bloqueado,
  marcar,
  cambiarPeso,
}: {
  titulo: string
  ejercicios: EjercicioConDistancia[]
  series: EdicionRegistro["series"]
  bloqueado: boolean
  marcar: (ejercicio: EjercicioConDistancia, hecho: boolean) => void
  cambiarPeso: (serieId: string, peso: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const hecho = (e: EjercicioConDistancia): boolean =>
    e.series.every((p) => series.find((r) => r.serieId === p.id)?.hecha === true)
  const hechos = ejercicios.filter(hecho).length
  const completo = hechos === ejercicios.length
  const [abierta, setAbierta] = useState(!completo)
  return (
    <View style={s.tarjeta}>
      <Pressable
        style={s.filaLista}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierta }}
        accessibilityLabel={`${titulo}, ${hechos} de ${ejercicios.length} hechos`}
        onPress={() => setAbierta(!abierta)}
      >
        <View style={[s.casilla, completo && s.casillaHecha]}>
          {completo && <Icono nombre="hecho" color={tema.sobreExito} tamano={14} />}
        </View>
        <Text style={s.tituloTarjeta}>{titulo}</Text>
        <Text style={s.tenue}>
          {hechos}/{ejercicios.length}
        </Text>
      </Pressable>
      {abierta &&
        ejercicios.map((ejercicio, n) => {
          const listo = hecho(ejercicio)
          const mostrarPeso =
            ejercicio.tipoCarga === "conCargaExterna" ||
            (ejercicio.tipoCarga === undefined &&
              ejercicio.series.some((serie) => serie.pesoKg !== null))
          return (
            <View key={ejercicio.id} style={[s.bloqueLista, n === 0 && s.primero]}>
              <Pressable
                style={s.elemento}
                accessibilityRole="checkbox"
                aria-checked={listo}
                accessibilityState={{
                  checked: listo,
                  disabled: bloqueado,
                }}
                accessibilityLabel={`${ejercicio.nombre}, ${ejercicio.dosis ?? resumenPrescrito(ejercicio)}`}
                disabled={bloqueado}
                onPress={() => marcar(ejercicio, !listo)}
              >
                <View style={[s.casilla, listo && s.casillaHecha]}>
                  {listo && <Icono nombre="hecho" color={tema.sobreExito} tamano={14} />}
                </View>
                <View style={s.textos}>
                  <Text style={s.nombreElemento}>{ejercicio.nombre}</Text>
                  <Text style={s.tenue}>{ejercicio.dosis ?? resumenPrescrito(ejercicio)}</Text>
                </View>
              </Pressable>
              {mostrarPeso &&
                ejercicio.series.map((prescrita, indice) => (
                  <View key={prescrita.id} style={s.filaPeso}>
                    <Text style={s.tenue}>Serie {indice + 1} · kg opcionales</Text>
                    <TextInput
                      accessibilityLabel={`Peso — ${ejercicio.nombre}, serie ${indice + 1}`}
                      editable={!bloqueado}
                      keyboardType="decimal-pad"
                      maxLength={30}
                      value={series.find((real) => real.serieId === prescrita.id)?.peso ?? ""}
                      onChangeText={(peso) => cambiarPeso(prescrita.id, peso)}
                      placeholder={
                        prescrita.pesoKg === null
                          ? "Opcional"
                          : String(prescrita.pesoKg).replace(".", ",")
                      }
                      placeholderTextColor={tema.marcador}
                      style={s.campoPeso}
                    />
                  </View>
                ))}
            </View>
          )
        })}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    cabecera: { gap: espacio[8] },
    relojSimple: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      flexShrink: 1,
    },
    tiempoSimple: {
      ...tipo.cifras,
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 17,
      flexShrink: 1,
    },
    terminarSimple: { color: tema.textoSecundario, fontFamily: tema.fuenteSemi, fontSize: 14 },
    progresoGuiado: {
      position: "absolute",
      bottom: 0,
      left: -10,
      right: -10,
      height: 3,
      overflow: "hidden",
      backgroundColor: tema.borde,
    },
    barra: { minHeight: alto.barraSuperior, flexDirection: "row", alignItems: "center" },
    lado: { flex: 1, minWidth: 88 },
    derecha: { alignItems: "flex-end" },
    izquierda: { flexDirection: "row", alignItems: "center" },
    pausa: {
      width: alto.tactil,
      height: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
    },
    disco: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: tema.superficie,
      alignItems: "center",
      justifyContent: "center",
    },
    reanudar: { backgroundColor: tema.boton },
    inactiva: { opacity: 0.6 },
    reloj: {
      ...tipo.reloj,
      flexShrink: 1,
      textAlign: "center",
      color: tema.acento,
    },
    terminar: {
      minHeight: alto.tactil,
      paddingHorizontal: espacio[12],
      borderRadius: radio.pastilla,
      justifyContent: "center",
    },
    pulsado: { opacity: 0.8 },
    textoTerminar: {
      color: tema.acento,
      fontFamily: tema.fuenteSemi,
      fontSize: 12,
      textTransform: "uppercase",
    },
    tenue: tipo.secundario,
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
      gap: espacio[12],
    },
    descanso: {
      backgroundColor: tema.barraAjuste,
      minHeight: 68,
      paddingTop: 6,
      paddingBottom: 14,
      flexWrap: "wrap",
      borderRadius: radio.campo,
      flexDirection: "row",
      alignItems: "center",
      gap: espacio[12],
      paddingHorizontal: espacio[12],
      marginVertical: espacio[8],
    },
    // Cuatro acciones en una fila también a 320 px.
    descansoLibre: { paddingBottom: 6, columnGap: 4 },
    medidaLibre: { minWidth: 60 },
    medidaDescanso: { flex: 1, minWidth: 76 },
    rotuloDescanso: { ...tipo.micro, fontSize: 10, color: tema.textoTenue },
    tituloTarjeta: { ...tipo.titulo, flex: 1, color: tema.texto },
    cuenta: {
      ...tipo.cifras,
      color: tema.acento,
      fontFamily: tema.fuentePortada,
      fontSize: 25,
      lineHeight: 32,
    },
    pistaDescanso: {
      position: "absolute",
      left: 12,
      right: 12,
      bottom: 8,
      height: 3,
      borderRadius: 2,
      backgroundColor: tema.superficieAlta,
      overflow: "hidden",
    },
    rellenoDescanso: {
      height: 4,
      backgroundColor: tema.acento,
      transformOrigin: "0% 50%",
    },
    filaLista: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
    casilla: {
      width: 28,
      height: 28,
      borderRadius: 8,
      borderWidth: 1.5,
      borderColor: tema.bordeFuerte,
      alignItems: "center",
      justifyContent: "center",
    },
    casillaHecha: { borderColor: tema.exito, backgroundColor: tema.exito },
    bloqueLista: { gap: 8, borderTopWidth: 1, borderTopColor: tema.borde, paddingTop: 10 },
    elemento: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 48,
    },
    primero: { marginTop: 2 },
    textos: { flex: 1, gap: 2 },
    nombreElemento: { color: tema.texto, fontFamily: tema.fuenteSemi, fontSize: 15 },
    filaPeso: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    campoPeso: {
      width: 112,
      height: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: tema.bordeFuerte,
      backgroundColor: tema.superficie,
      color: tema.texto,
      fontFamily: tema.fuenteBoton,
      fontSize: 16,
      textAlign: "center",
    },
  }),
)
