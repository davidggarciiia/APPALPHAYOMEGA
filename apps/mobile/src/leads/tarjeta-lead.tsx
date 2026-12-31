import { memo, useEffect, useState } from "react"
import { StyleSheet, Text, View } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated"
import Svg, { Circle } from "react-native-svg"
import type { Lead } from "@alpha-omega/shared"

import { Icono } from "../componentes/iconos"
import { CURVA, DURACION, useMovimientoReducido } from "../componentes/movimiento"
import { Pulsable } from "../componentes/pulsable"
import { tiempoRelativo } from "../lib/tiempo-relativo"
import { crearEstilos, espacio, radio, useTema } from "../tema"
import { INTERES, NIVEL, nombreDeOrigen } from "./textos"

/** Solo se escalonan las primeras; las demás aparecen al desplazarse y no deben hacer esperar. */
export const TARJETAS_ESCALONADAS = 8

export const TarjetaLead = memo(function TarjetaLead({
  lead,
  turno,
  saliendo,
  escribir,
  llamar,
  opciones,
  alSalir,
}: {
  lead: Lead
  /** Puesto en la entrada escalonada, o null si ya se había visto. */
  turno: number | null
  /** Ha dejado de pertenecer a esta lista: se pliega y avisa al terminar. */
  saliendo: boolean
  escribir: (lead: Lead) => void
  llamar: (lead: Lead) => void
  opciones: (id: string) => void
  alSalir: (id: string) => void
}): React.JSX.Element {
  const { tema } = useTema()
  const s = useEstilos()
  const reducido = useMovimientoReducido()
  const [puesto] = useState(turno)
  const entrada = useSharedValue(puesto === null || reducido ? 1 : 0)
  const presencia = useSharedValue(1)
  const alto = useSharedValue(0)
  const { id } = lead

  useEffect(() => {
    entrada.value =
      puesto === null || reducido
        ? 1
        : withDelay(
            puesto * 40,
            withTiming(1, { duration: DURACION.normal, easing: CURVA.entrada }),
          )
    return () => cancelAnimation(entrada)
  }, [puesto, reducido, entrada])

  useEffect(() => {
    const destino = saliendo ? 0 : 1
    presencia.value = reducido
      ? destino
      : withTiming(destino, {
          duration: DURACION.normal,
          easing: saliendo ? CURVA.suave : CURVA.entrada,
        })
    const fin = saliendo ? setTimeout(() => alSalir(id), reducido ? 0 : DURACION.normal) : undefined
    return () => {
      clearTimeout(fin)
      cancelAnimation(presencia)
    }
  }, [saliendo, reducido, id, alSalir, presencia])

  const estilo = useAnimatedStyle(() => ({
    opacity: entrada.value * presencia.value,
    height: presencia.value < 1 && alto.value > 0 ? alto.value * presencia.value : "auto",
    transform: [{ translateY: 14 * (1 - entrada.value) }],
  }))

  const entro = tiempoRelativo(lead.creadoEn, Date.now())
  const perfil = [lead.nivel && NIVEL[lead.nivel], lead.edad && `${lead.edad} años`]
  return (
    <Animated.View style={[s.recorte, estilo]} pointerEvents={saliendo ? "none" : "auto"}>
      <View
        style={s.hueco}
        onLayout={(evento) => {
          alto.value = evento.nativeEvent.layout.height
        }}
      >
        <View style={s.tarjeta} testID={`lead-${id}`}>
          <View style={s.cabecera}>
            <View style={s.titulares}>
              <Text style={s.nombre} accessibilityRole="header" aria-level={2}>
                {lead.nombre}
              </Text>
              <Text style={s.tenue}>
                {[
                  entro.charAt(0).toUpperCase() + entro.slice(1),
                  lead.origen && nombreDeOrigen(lead.origen),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Text>
            </View>
            <Pulsable
              style={s.mas}
              accessibilityLabel={`Más opciones de ${lead.nombre}`}
              onPress={() => opciones(id)}
            >
              <View aria-hidden>
                <Svg width={24} height={24} viewBox="0 0 24 24">
                  {[5, 12, 19].map((x) => (
                    <Circle key={x} cx={x} cy={12} r={1.8} fill={tema.textoSecundario} />
                  ))}
                </Svg>
              </View>
            </Pulsable>
          </View>
          <Text style={s.intereses}>{lead.intereses.map((i) => INTERES[i]).join(" · ")}</Text>
          {perfil.some(Boolean) && (
            <Text style={s.tenue}>{perfil.filter(Boolean).join(" · ")}</Text>
          )}
          {lead.nota && (
            <Text style={s.nota} numberOfLines={3}>
              {lead.nota}
            </Text>
          )}
          <View style={s.acciones}>
            <Pulsable
              style={[s.accion, s.whatsapp]}
              accessibilityLabel={`WhatsApp a ${lead.nombre}`}
              onPress={() => escribir(lead)}
            >
              <Icono nombre="comentario" color={tema.acento} tamano={20} />
              <Text style={s.textoWhatsapp}>WhatsApp</Text>
            </Pulsable>
            <Pulsable
              style={[s.accion, s.llamar]}
              accessibilityLabel={`Llamar a ${lead.nombre}`}
              onPress={() => llamar(lead)}
            >
              <Icono nombre="telefono" color={tema.texto} tamano={19} />
              <Text style={s.textoLlamar}>Llamar</Text>
            </Pulsable>
          </View>
        </View>
      </View>
    </Animated.View>
  )
})

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    recorte: { overflow: "hidden" },
    hueco: { paddingBottom: espacio[12] },
    tarjeta: {
      backgroundColor: tema.superficie,
      borderRadius: radio.tarjeta,
      padding: espacio[16],
      gap: espacio[8],
    },
    cabecera: { flexDirection: "row", alignItems: "flex-start", gap: espacio[8] },
    titulares: { flex: 1, minWidth: 0, gap: espacio[2] },
    nombre: { ...tipo.fila, color: tema.texto },
    tenue: tipo.secundario,
    mas: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radio.pastilla,
      marginTop: -espacio[8],
      marginRight: -espacio[8],
    },
    intereses: { ...tipo.cuerpo, color: tema.texto },
    nota: {
      ...tipo.cuerpo,
      color: tema.textoSecundario,
      borderLeftWidth: 2,
      borderLeftColor: tema.bordeDestacado,
      paddingLeft: espacio[12],
    },
    acciones: { flexDirection: "row", flexWrap: "wrap", gap: espacio[8], marginTop: espacio[4] },
    accion: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: espacio[8],
      minHeight: 48,
      paddingHorizontal: espacio[12],
      borderWidth: 1,
      borderRadius: radio.campo,
    },
    whatsapp: { flexGrow: 2, backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    llamar: { flexGrow: 1, borderColor: tema.bordeFuerte },
    textoWhatsapp: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: tema.acento },
    textoLlamar: { ...tipo.cuerpo, fontFamily: tema.fuenteSemi, color: tema.texto },
  }),
)
