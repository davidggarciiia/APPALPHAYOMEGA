import { Apariencia } from "../src/componentes/apariencia"
import anton from "../assets/fonts/Anton-Regular.ttf"
import deporte from "../assets/fonts/ArchivoCondensedBlack.ttf"
import regular from "../assets/fonts/Inter400.ttf"
import semi from "../assets/fonts/Inter600.ttf"
import negrita from "../assets/fonts/Inter700.ttf"
import {
  DarkTheme,
  Stack,
  ThemeProvider,
  useFocusEffect,
  usePathname,
  useRouter,
  useSegments,
  type ErrorBoundaryProps,
  type Href,
} from "expo-router"
import { StatusBar } from "expo-status-bar"
import { useFonts } from "expo-font"
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native"

import { ProveedorDeSesion, useSesion } from "../src/sesion"
import { crearEstilos, useTema } from "../src/tema"
import { PlanoPrincipal } from "../src/componentes/modal"
import { Armazon } from "../src/componentes/armazon"
import { ProveedorNotificaciones } from "../src/notificaciones/contexto"
import { useModoInicial } from "../src/componentes/preferencia-inicio"
import { PantallaDeCarga } from "../src/componentes/pantalla-de-carga"
import { PantallaDeError } from "../src/componentes/pantalla-de-error"
import {
  guardarDestinoSiProcede,
  marcarSesionIniciada,
  tomarDestino,
} from "../src/componentes/destino-tras-login"
import { crearApiConsentimiento, PuertaConsentimiento } from "../src/consentimiento"
import { memoriaDeConsentimiento } from "../src/memoria-consentimiento"

/** Un enlace de cuenta también puede abrirse mientras otra cuenta sigue iniciada. */
const RUTAS_DE_CUENTA = ["activar", "recuperar", "restablecer"]
const RUTAS_PUBLICAS = ["login", ...RUTAS_DE_CUENTA]

/** Los de la dirección: `(secciones)` agrupa archivos y no aparece en ella. */
function useSegmentosVisibles(): string[] {
  const segmentos = useSegments()
  return useMemo(() => segmentos.filter((s) => !s.startsWith("(")), [segmentos])
}

/** Si una pantalla falla al pintarse, se ve esto en lugar de una pantalla en blanco. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps): React.JSX.Element {
  return <PantallaDeError alReintentar={() => void retry()} />
}

/**
 * Manda al login a quien no tiene sesion y saca del login a quien si la tiene.
 *
 * Vive aqui, en la raiz, y no dentro de cada pantalla: una comprobacion por
 * pantalla se olvida en la pantalla numero doce.
 */
function RedireccionDeSesion(): null {
  const { estado, sesionCaducada } = useSesion()
  const segmentos = useSegmentosVisibles()
  const ruta = usePathname()
  const router = useRouter()

  // El foco espera a que Expo registre la pila; antes puede reemplazar la raíz y repetir la intro.
  useFocusEffect(
    useCallback(() => {
      if (estado.fase === "comprobando") {
        return
      }

      const enRutaPublica = RUTAS_PUBLICAS.includes(segmentos[0] ?? "")

      if (estado.fase === "dentro") marcarSesionIniciada()

      if (estado.fase === "fuera" && !enRutaPublica) {
        // Se recuerda el destino de un enlace en frío o de una sesión caducada; tras
        // cerrar sesión a propósito no, para que otra persona no herede la pantalla.
        guardarDestinoSiProcede(ruta, sesionCaducada)
        router.replace("/login")
      } else if (estado.fase === "dentro" && segmentos[0] === "login") {
        router.replace((tomarDestino() ?? "/") as Href)
      } else if (
        estado.fase === "local" &&
        !RUTAS_DE_CUENTA.includes(segmentos[0] ?? "") &&
        segmentos[0] !== "entrenamiento" &&
        segmentos[0] !== "nutricion"
      ) {
        router.replace("/entrenamiento")
      }
    }, [estado, sesionCaducada, segmentos, ruta, router]),
  )

  return null
}

function PantallaConSesion({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <View role="main" style={{ flex: 1 }}>
      <RedireccionDeSesion />
      {children}
    </View>
  )
}

function Enrutador(): React.JSX.Element {
  const { tema, claro } = useTema()
  const estilos = useEstilos()
  const { estado, sinConexion, reintentar, pedir, salir } = useSesion()

  const navegacion = useMemo(
    () => ({
      ...DarkTheme,
      dark: !claro,
      colors: {
        ...DarkTheme.colors,
        background: "transparent",
        card: tema.cabecera,
        text: tema.texto,
        primary: tema.acento,
        border: tema.borde,
      },
    }),
    [claro, tema],
  )
  const segmentos = useSegmentosVisibles()
  const enlaceDeCuenta = RUTAS_DE_CUENTA.includes(segmentos[0] ?? "")
  const consentimiento = useMemo(() => crearApiConsentimiento(pedir), [pedir])
  const cuenta = estado.fase === "dentro" ? estado.usuario.id : null
  const recuerdo = useMemo(
    () => (cuenta === null ? undefined : memoriaDeConsentimiento(cuenta)),
    [cuenta],
  )

  if (estado.fase === "comprobando") {
    return (
      <View style={estilos.centrado}>
        <ActivityIndicator
          color={tema.acento}
          size="large"
          accessibilityLabel="Comprobando tu sesión"
        />
      </View>
    )
  }

  // Se conserva el token guardado: el problema es la red, no la credencial. Por
  // eso se ofrece reintentar en vez de mandar directamente al login.
  if (estado.fase === "fuera" && sinConexion && !enlaceDeCuenta) {
    return (
      <View style={estilos.centrado}>
        <Text style={estilos.marca}>ALPHA &amp; OMEGA</Text>
        <Text style={estilos.aviso}>No hemos podido conectar con el servidor.</Text>
        <Text style={estilos.detalle}>
          Tu sesión sigue guardada. Si tienes cobertura, el servidor está arrancando y entrarás solo
          en menos de un minuto.
        </Text>
        <Pressable
          style={({ pressed }) => [estilos.boton, pressed && estilos.botonPulsado]}
          onPress={reintentar}
          accessibilityRole="button"
        >
          <Text style={estilos.textoBoton}>Reintentar</Text>
        </Pressable>
      </View>
    )
  }

  const contenido = (
    <Stack
      screenLayout={PantallaConSesion}
      screenOptions={{
        headerShown: false,
        animation: "none",
        contentStyle: { backgroundColor: "transparent" },
      }}
    />
  )
  const pantalla = enlaceDeCuenta ? contenido : <Armazon>{contenido}</Armazon>
  const pila =
    !enlaceDeCuenta &&
    estado.fase === "dentro" &&
    ["cliente", "entrenador"].includes(estado.usuario.rol) ? (
      <ProveedorNotificaciones key={`${estado.usuario.id}:${estado.usuario.rol}`}>
        {pantalla}
      </ProveedorNotificaciones>
    ) : (
      pantalla
    )
  // Un cliente da su consentimiento de datos de salud antes de usar la app.
  return (
    <ThemeProvider value={navegacion}>
      {!enlaceDeCuenta && estado.fase === "dentro" && estado.usuario.rol === "cliente" ? (
        <PuertaConsentimiento
          key={estado.usuario.id}
          api={consentimiento}
          memoria={recuerdo}
          salir={() => void salir()}
        >
          {pila}
        </PuertaConsentimiento>
      ) : (
        pila
      )}
    </ThemeProvider>
  )
}

function EsperaDeSesion({ alComprobar }: { alComprobar: (lista: boolean) => void }): null {
  const { estado } = useSesion()
  useEffect(() => {
    alComprobar(estado.fase !== "comprobando")
  }, [estado.fase, alComprobar])
  return null
}

export default function DisposicionRaiz(): React.JSX.Element {
  return (
    <Apariencia>
      <Raiz />
    </Apariencia>
  )
}
function Raiz() {
  const { claro } = useTema()
  const modo = useModoInicial()
  const [cubierto, fijarCubierto] = useState(true)
  const liberar = useCallback(() => fijarCubierto(false), [])
  const [sesionComprobada, fijarSesionComprobada] = useState(false)
  const [fuentes, errorFuentes] = useFonts({
    Anton: anton,
    ArchivoCondensedBlack: deporte,
    Inter400: regular,
    Inter600: semi,
    Inter700: negrita,
  })
  const fuentesListas = fuentes || !!errorFuentes
  // La sesión se comprueba a la vez que se cargan las fuentes: la pantalla de
  // carga cubre ambas esperas y solo se retira cuando las dos han acabado.
  return (
    <>
      <ProveedorDeSesion>
        <StatusBar style={claro ? "dark" : "light"} />
        {fuentesListas && (
          <PlanoPrincipal cubierto={cubierto}>
            <Enrutador />
          </PlanoPrincipal>
        )}
        <EsperaDeSesion alComprobar={fijarSesionComprobada} />
      </ProveedorDeSesion>
      {/* La intro vive fuera del árbol que se remonta al cambiar de cuenta. */}
      <PantallaDeCarga modo={modo} alLiberar={liberar} lista={fuentesListas && sesionComprobada} />
    </>
  )
}

const useEstilos = crearEstilos(({ tema, fondoDeMarca, degradadoOro }) =>
  StyleSheet.create({
    centrado: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
      ...fondoDeMarca,
    },
    // Sin fuentes propias todavía: la carga de fuentes puede no haber terminado.
    marca: {
      color: tema.acento,
      fontSize: 20,
      letterSpacing: 4,
      fontWeight: "700",
      marginBottom: 32,
    },
    aviso: { color: tema.texto, fontSize: 16, textAlign: "center" },
    detalle: { color: tema.textoTenue, fontSize: 13, textAlign: "center", marginTop: 8 },
    boton: {
      ...degradadoOro,
      borderRadius: 14,
      marginTop: 28,
      minHeight: 52,
      paddingHorizontal: 32,
      justifyContent: "center",
    },
    botonPulsado: { opacity: 0.85 },
    textoBoton: { color: tema.sobreAcento, fontSize: 16, fontWeight: "700" },
  }),
)
