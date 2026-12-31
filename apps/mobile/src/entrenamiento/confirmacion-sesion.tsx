import { StyleSheet, Text, useWindowDimensions, View } from "react-native"
import { BotonEnlace, BotonPrincipal } from "../componentes/botones"
import { Cascada } from "../componentes/entradas"
import { NumeroCuenta } from "../componentes/numero-cuenta"
import { TrazoLogo } from "../componentes/trazo-logo"
import { espacio, crearEstilos, topeDeLetra } from "../tema"

const LOGO = 80
const TITULO = { enviando: "ENVIANDO", enviado: "ENVIADO", guardado: "GUARDADO" } as const

export type PropsConfirmacionSesion = {
  /** «enviando» ocupa el mismo sitio que «enviado»: al terminar solo cambia lo que toca. */
  estado: "enviando" | "enviado" | "guardado"
  hechas: number
  total: number
  /** Segundos reales de actividad; null en registros antiguos sin reloj. */
  duracion: number | null
  /** Qué sesión es: «Empuje A». */
  nombre?: string
  /** Cuándo era, ya legible: «Lunes, 21 nov». */
  fecha?: string
  /** Falso al abrir una sesión ya enviada: se ve el resumen sin repetir la celebración. */
  celebrar?: boolean
  salir?: () => void
  reintentar?: () => void
  ocupado?: boolean
}

export function ConfirmacionSesion({
  estado,
  hechas,
  total,
  duracion,
  nombre,
  fecha,
  celebrar = true,
  salir,
  reintentar,
  ocupado = false,
}: PropsConfirmacionSesion): React.JSX.Element {
  const estilos = useEstilos()
  const { width } = useWindowDimensions()
  const enviando = estado === "enviando"
  const celebra = estado === "enviado" && celebrar
  const sesion = [nombre, fecha].filter(Boolean).join(" · ")
  const minutos = duracion === null ? null : Math.max(0, Math.round(duracion / 60))
  const tiempo =
    minutos === null
      ? null
      : minutos >= 60
        ? `${Math.floor(minutos / 60)} h ${minutos % 60} min`
        : `${minutos} min`
  const resumen = `${hechas} de ${total} series${tiempo === null ? "" : ` · ${tiempo}`}`

  return (
    <View style={estilos.raiz}>
      {enviando && <View style={estilos.logo} />}
      {celebra && <TrazoLogo tamano={LOGO} estilo={estilos.logo} />}
      <Cascada orden={celebra ? 0 : Infinity}>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion={enviando ? "polite" : undefined}
          maxFontSizeMultiplier={topeDeLetra.titular}
          style={[estilos.titulo, width < 340 && estilos.tituloEstrecho]}
        >
          {TITULO[estado]}
        </Text>
      </Cascada>
      {sesion !== "" && <Text style={estilos.sesion}>{sesion}</Text>}
      <View
        accessible={!enviando}
        accessibilityRole="text"
        accessibilityLabel={resumen}
        aria-hidden={enviando}
        style={enviando && estilos.reservado}
      >
        <View style={estilos.resumen} importantForAccessibility="no-hide-descendants">
          {celebra ? (
            <NumeroCuenta valor={hechas} style={estilos.resumenTexto} />
          ) : (
            <Text style={estilos.resumenTexto}>{hechas}</Text>
          )}
          <Text style={estilos.resumenTexto}>
            {" "}
            de {total} series{tiempo === null ? "" : ` · ${tiempo}`}
          </Text>
        </View>
      </View>
      {estado === "guardado" && (
        <Text style={estilos.pendiente}>Se enviará cuando tengas conexión.</Text>
      )}
      {(salir || enviando) && (
        <BotonPrincipal
          texto="Listo"
          onPress={salir ?? (() => undefined)}
          ocupado={enviando}
          sinMargen
        />
      )}
      {estado === "guardado" && reintentar && (
        <BotonEnlace texto="Reintentar ahora" onPress={reintentar} ocupado={ocupado} />
      )}
    </View>
  )
}

const useEstilos = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    raiz: { gap: espacio[12], paddingVertical: espacio[16] },
    // Redondo como el emblema: el fondo del vídeo no es el de la pantalla y se vería un cuadro.
    logo: { width: LOGO, height: LOGO, borderRadius: LOGO / 2 },
    reservado: { opacity: 0 },
    titulo: { ...tipo.heroGrande, fontSize: 64, lineHeight: 68 },
    // A 320 px «ENVIANDO» y «GUARDADO» no caben en una línea; el alto no cambia.
    tituloEstrecho: { fontSize: 56 },
    sesion: { ...tipo.cuerpo, color: tema.texto },
    resumen: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
    resumenTexto: { ...tipo.cuerpo, ...tipo.cifras, color: tema.textoSecundario },
    pendiente: { ...tipo.cuerpo, color: tema.textoTenue },
  }),
)
