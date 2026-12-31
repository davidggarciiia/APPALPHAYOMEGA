import { useId } from "react"
import { StyleSheet, Text, useWindowDimensions, View } from "react-native"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import entrenador from "../../assets/color/entrenador.jpg"
import { FotoPortada } from "../componentes/foto-portada"
import { Icono } from "../componentes/iconos"
import { Pulsable } from "../componentes/pulsable"
import { fechaLegible } from "../entrenamiento/fechas"
import { alto, crearEstilos, espacio, marca, oscuro, radio, topeDeLetra } from "../tema"

export function CabeceraEntrenador({
  nombre,
  hoy,
  agenda,
  fotos,
  leads,
}: {
  nombre: string
  hoy: string
  agenda: () => void
  fotos: () => void
  leads: () => void
}): React.JSX.Element {
  const s = useEstilos()
  const id = useId()
  const { width } = useWindowDimensions()
  const primero = nombre.trim().split(/\s+/)[0]
  const saludo = primero ? `Hola, ${primero}` : "Tu equipo"
  const grande = width >= 600
  return (
    <View style={[s.portada, grande && s.amplia]}>
      <FotoPortada fuente={entrenador} />
      <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#000" stopOpacity={0.45} />
              <Stop offset="46%" stopColor="#000" stopOpacity={0.55} />
              <Stop offset="66%" stopColor="#000" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
      <View style={s.textos}>
        <Text style={s.fecha}>{fechaLegible(hoy).replace(",", " ·")}</Text>
        <Text
          maxFontSizeMultiplier={topeDeLetra.titular}
          style={[s.nombre, grande && s.grande, (width < 365 || saludo.length > 11) && s.estrecho]}
          accessibilityRole="header"
          aria-level={1}
          accessibilityLabel={saludo}
          numberOfLines={2}
        >
          {saludo}
        </Text>
      </View>
      <View style={s.atajos}>
        <Pulsable style={s.agenda} accessibilityLabel="Abrir agenda de reservas" onPress={agenda}>
          <Icono nombre="plan" color={oscuro.tema.sobreAcento} tamano={20} />
          <Text style={s.agendaTexto}>Agenda</Text>
        </Pulsable>
        <Pulsable
          style={[s.agenda, s.fotos]}
          accessibilityLabel="Fotos de progreso"
          onPress={fotos}
        >
          <Icono nombre="fotos" color={marca.marfil} tamano={20} />
          <Text style={[s.agendaTexto, s.fotosTexto]}>Fotos</Text>
        </Pulsable>
        <Pulsable
          style={[s.agenda, s.fotos]}
          accessibilityLabel="Leads del formulario"
          onPress={leads}
        >
          <Icono nombre="leads" color={marca.marfil} tamano={20} />
          <Text style={[s.agendaTexto, s.fotosTexto]}>Leads</Text>
        </Pulsable>
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    portada: {
      marginHorizontal: -20,
      marginTop: -8,
      overflow: "hidden",
      backgroundColor: oscuro.tema.fondo,
      minHeight: 166,
      justifyContent: "center",
      alignItems: "flex-start",
      paddingHorizontal: 20,
      paddingVertical: espacio[16],
      gap: espacio[16],
    },
    amplia: { minHeight: 230, gap: espacio[20] },
    textos: { width: "59%", gap: espacio[4] },
    fecha: { ...tipo.micro, color: marca.luz, letterSpacing: 1.45 },
    nombre: {
      fontFamily: tema.fuentePortada,
      color: oscuro.tema.texto,
      textTransform: "uppercase",
      fontSize: 41,
      lineHeight: 48,
      letterSpacing: -0.55,
    },
    estrecho: { fontSize: 34, lineHeight: 41 },
    grande: { fontSize: 56, lineHeight: 64 },
    atajos: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[8] },
    fotos: { backgroundColor: oscuro.tema.scrim, borderColor: marca.marfil, borderWidth: 1 },
    fotosTexto: { color: marca.marfil },
    agenda: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: espacio[8],
      minHeight: alto.tactil,
      // Con 16 los tres accesos no caben en una fila a 360 px.
      paddingHorizontal: espacio[12],
      borderRadius: radio.pastilla,
      backgroundColor: marca.marfil,
    },
    agendaTexto: { ...tipo.cuerpo, fontFamily: tema.fuenteBoton, color: oscuro.tema.sobreAcento },
  }),
)
