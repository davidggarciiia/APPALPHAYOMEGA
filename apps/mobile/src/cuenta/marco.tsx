import type { ReactNode } from "react"
import { useRouter } from "expo-router"
import { Image, StyleSheet, Text, useWindowDimensions, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import fuerza from "../../assets/color/preparacion.jpg"
import hierro from "../../assets/color/hierro.jpg"
import logotipo from "../../assets/logotipo.webp"
import { CambiarApariencia } from "../componentes/apariencia"
import {
  BotonEnlace,
  BotonPrincipal,
  BotonSecundario,
  PantallaDeFormulario,
} from "../componentes/formulario"
import { FotoPortada } from "../componentes/foto-portada"
import { abrirInstalacion } from "../lib/instalar-app"
import { useSesion } from "../sesion"
import { crearEstilos, espacio, oscuro } from "../tema"

/** Las tres rutas públicas de cuenta comparten el encuadre y los controles
 * de accesibilidad del acceso. Solo la foto se anima, respetando reducir movimiento. */
export function MarcoCuenta({
  titulo,
  explicacion,
  activacion = false,
  children,
}: {
  titulo: string
  explicacion: string
  activacion?: boolean
  children: ReactNode
}): React.JSX.Element {
  const s = useEstilosCuenta()
  const { width } = useWindowDimensions()
  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.pantalla}>
      <PantallaDeFormulario sinTarjeta>
        <View style={[s.portada, width >= 650 && s.amplia]}>
          <FotoPortada fuente={activacion ? fuerza : hierro} />
          <View style={s.cabecera}>
            <Image
              source={logotipo}
              resizeMode="contain"
              style={s.logo}
              accessibilityLabel="Alpha & Omega Training"
            />
            <CambiarApariencia compacto />
          </View>
          <Text
            accessibilityRole="header"
            aria-level={1}
            accessibilityLiveRegion="polite"
            style={[s.titulo, width < 365 && s.estrecho, width >= 650 && s.grande]}
          >
            {titulo}
          </Text>
        </View>
        <View style={s.cuerpo}>
          <Text style={s.detalle}>{explicacion}</Text>
          {children}
        </View>
      </PantallaDeFormulario>
    </SafeAreaView>
  )
}

/** El correo de activación se puede abrir con otra sesión iniciada.
 * Se evita devolver al usuario al inicio de otra cuenta como si ya hubiese entrado. */
export function SalidaCuenta({
  correo,
  exito = false,
  ofrecerApp = false,
  bloqueada = false,
}: {
  correo?: string
  exito?: boolean
  /** Quien acaba de activar su cuenta llega desde un correo y puede no saber que hay app. */
  ofrecerApp?: boolean
  bloqueada?: boolean
}): React.JSX.Element {
  const { estado } = useSesion()
  const router = useRouter()
  const s = useEstilosCuenta()
  if (estado.fase === "dentro" || estado.fase === "local") {
    if (exito && estado.fase === "dentro")
      return (
        <>
          <Text style={s.nota}>
            Este dispositivo tiene una sesión abierta. Para usar otra cuenta, cierra la sesión desde
            tu perfil.
          </Text>
          <BotonPrincipal texto="Ir a mi perfil" onPress={() => router.replace("/perfil")} />
        </>
      )
    return (
      <BotonEnlace
        texto="Volver a mi cuenta"
        deshabilitado={bloqueada}
        onPress={() => router.replace("/")}
      />
    )
  }
  const entrar = () =>
    router.replace(correo ? { pathname: "/login", params: { email: correo } } : "/login")
  const instalar = ofrecerApp ? abrirInstalacion() : null
  return exito ? (
    <>
      <BotonPrincipal texto="Entrar" flecha onPress={entrar} />
      {instalar && <BotonSecundario texto="Instalar la app en el móvil" onPress={instalar} />}
    </>
  ) : (
    <BotonEnlace texto="Volver a entrar" deshabilitado={bloqueada} onPress={entrar} />
  )
}

export const useEstilosCuenta = crearEstilos(({ tipo, tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1, backgroundColor: tema.fondo },
    portada: {
      marginHorizontal: -20,
      marginTop: -8,
      backgroundColor: oscuro.tema.fondo,
      minHeight: 214,
      paddingHorizontal: 20,
      paddingTop: espacio[12],
      paddingBottom: espacio[20],
      gap: espacio[28],
      justifyContent: "space-between",
    },
    amplia: { minHeight: 255, paddingHorizontal: espacio[28] },
    cabecera: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    logo: { width: 130, height: 48 },
    titulo: {
      color: oscuro.tema.texto,
      fontFamily: tema.fuentePortada,
      textTransform: "uppercase",
      fontSize: 42,
      lineHeight: 48,
      letterSpacing: -0.6,
      maxWidth: "85%",
    },
    estrecho: { fontSize: 35, lineHeight: 41, maxWidth: "100%" },
    grande: { fontSize: 56, lineHeight: 64, maxWidth: "74%" },
    cuerpo: { maxWidth: 460, width: "100%", alignSelf: "center", paddingTop: espacio[20] },
    detalle: { ...tipo.cuerpo, color: tema.texto },
    nota: { ...tipo.secundario, color: tema.textoTenue, marginTop: espacio[12] },
    destino: { ...tipo.fila, color: tema.texto, marginTop: espacio[12] },
  }),
)
