import { zodResolver } from "@hookform/resolvers/zod"
import { useLocalSearchParams, useRouter } from "expo-router"
import { useContext, useEffect, useState } from "react"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"
import { CredencialesSchema, type Credenciales } from "@alpha-omega/shared"
import {
  Image,
  KeyboardAvoidingView,
  useWindowDimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import Animated, { useAnimatedStyle } from "react-native-reanimated"
import portada from "../assets/portada-acceso.webp"
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg"

import logotipo from "../assets/logotipo.webp"
import { CambiarApariencia } from "../src/componentes/apariencia"
import { Aparicion } from "../src/componentes/aparicion"
import { vibrar } from "../src/componentes/botones"
import { cierreAlDesplazar } from "../src/componentes/cierre-teclado"
import { Cascada } from "../src/componentes/entradas"
import { PlanoCubierto } from "../src/componentes/plano-cubierto"
import { useEntrada, useSacudida } from "../src/componentes/transiciones"
import { AvisoDeError, BotonEnlace, BotonPrincipal, Campo } from "../src/componentes/formulario"
import { despertarApi, ErrorDeRed, ErrorDeSesion } from "../src/lib/api"
import { useEnvioUnico } from "../src/lib/envio-unico"
import { useSesion } from "../src/sesion"
import { alto, espacio, crearEstilos, useTema, oscuro, topeDeLetra } from "../src/tema"

const CorreoSchema = z.email()

/** Al abrir la app se monta tapado por el logo: la entrada se guarda para cuando se vea. */
export default function Login(): React.JSX.Element {
  return <Acceso key={useContext(PlanoCubierto) ? "tapado" : "visible"} />
}

/** La foto se asienta mientras caen el título y los campos. */
function FotoDeAcceso({ children }: { children: React.ReactNode }): React.JSX.Element {
  const entrada = useEntrada(420)
  const estilo = useAnimatedStyle(() => ({
    opacity: 0.4 + 0.6 * entrada.value,
    transform: [{ scale: 1.06 - 0.06 * entrada.value }],
  }))
  return <Animated.View style={[StyleSheet.absoluteFill, estilo]}>{children}</Animated.View>
}

function Acceso(): React.JSX.Element {
  const { tema, claro } = useTema()
  const { width, height } = useWindowDimensions()
  const amplio = width >= 740
  // Ancla la foto 3:4 arriba a la derecha para conservar la cara en tablet y móvil.
  const encuadre = {
    minHeight: (width * (amplio ? 0.52 : 1) * 4) / 3,
    minWidth: amplio ? height * 0.75 : 0,
  }
  const s = useEstilos()
  const { entrar, sesionCaducada } = useSesion()
  const router = useRouter()
  // Tras activar la cuenta, el correo llega ya escrito. La contraseña nunca viaja.
  const parametros = useLocalSearchParams<{ email?: string }>()
  const correoInicial =
    typeof parametros?.email === "string" && CorreoSchema.safeParse(parametros.email).success
      ? parametros.email
      : ""
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [mostrarContrasena, fijarMostrarContrasena] = useState(false)
  const sacudida = useSacudida()

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credenciales>({
    resolver: zodResolver(CredencialesSchema),
    defaultValues: { email: correoInicial, contrasena: "" },
  })

  const enviar = handleSubmit(async (credenciales) => {
    setErrorGeneral(null)

    try {
      await entrar(credenciales)
    } catch (error) {
      sacudida.sacudir()
      vibrar("error")
      // Un mismo mensaje para credenciales mal y para correo inexistente. El
      // servidor ya no los distingue; la app tampoco debe hacerlo, o se pierde
      // aqui lo que se protegio alli.
      if (error instanceof ErrorDeSesion) {
        setErrorGeneral("Correo o contraseña incorrectos")
      } else if (error instanceof ErrorDeRed) {
        setErrorGeneral("No hemos podido conectar. Revisa tu conexión.")
      } else {
        setErrorGeneral("Algo ha fallado en el servidor. Inténtalo en un momento.")
      }
    }
  })
  const enviarUnaVez = useEnvioUnico(enviar)
  // Mientras la persona escribe, el servidor en reposo va arrancando.
  useEffect(() => void despertarApi(), [])
  const [tarda, setTarda] = useState(false)
  useEffect(() => {
    if (!isSubmitting) return
    const aviso = setTimeout(() => setTarda(true), 5_000)
    return () => {
      clearTimeout(aviso)
      setTarda(false)
    }
  }, [isSubmitting])

  return (
    <SafeAreaView edges={["bottom", "left", "right"]} style={s.pantalla}>
      <KeyboardAvoidingView
        style={s.flexible}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[s.contenido, amplio && s.escritorio]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={cierreAlDesplazar}
        >
          <View style={[s.identidad, amplio && s.lateral]}>
            <View style={s.recorteFoto} pointerEvents="none" aria-hidden>
              <FotoDeAcceso>
                <Image
                  source={portada}
                  style={[s.imagen, encuadre]}
                  resizeMode="cover"
                  accessible={false}
                />
              </FotoDeAcceso>
              <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                <Defs>
                  <LinearGradient id="luzAcceso" x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop offset="0%" stopColor={oscuro.tema.fondo} stopOpacity={0.45} />
                    <Stop offset="37%" stopColor={oscuro.tema.fondo} stopOpacity={0} />
                    <Stop offset="72%" stopColor={oscuro.tema.fondo} stopOpacity={0.38} />
                    <Stop offset="100%" stopColor={oscuro.tema.fondo} stopOpacity={1} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#luzAcceso)" />
              </Svg>
            </View>
            <SafeAreaView edges={["top"]}>
              <View style={s.superior}>
                <Image
                  source={logotipo}
                  style={s.emblema}
                  resizeMode="contain"
                  accessibilityLabel="Alpha & Omega Training"
                />
                <CambiarApariencia compacto />
              </View>
            </SafeAreaView>
            <Cascada orden={1} style={s.titular}>
              <Text
                accessibilityRole="header"
                accessibilityLabel="Inicia sesión"
                maxFontSizeMultiplier={topeDeLetra.titular}
                style={[s.marca, amplio && s.grande]}
              >
                INICIA{"\n"}SESIÓN<Text style={s.oro}>.</Text>
              </Text>
            </Cascada>
          </View>
          <View style={[s.panel, claro && !amplio && s.solapa, amplio && s.panelAncho]}>
            <Animated.View style={[s.formulario, sacudida.estilo]}>
              {sesionCaducada && <AvisoDeError mensaje="Tu sesión ha caducado. Entra otra vez." />}
              {errorGeneral !== null && (
                <Aparicion>
                  <AvisoDeError mensaje={errorGeneral} />
                </Aparicion>
              )}

              <Cascada orden={2} style={s.clave}>
                <Controller
                  control={control}
                  name="email"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Campo
                      etiqueta="Correo"
                      soloPlaceholder
                      style={s.campoConIcono}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      autoCapitalize="none"
                      autoComplete="email"
                      keyboardType="email-address"
                      placeholder="Correo"
                      error={errors.email !== undefined ? "Correo no válido" : undefined}
                    />
                  )}
                />

                <Simbolo tipo="correo" />
              </Cascada>
              <Cascada orden={3} style={s.clave}>
                <Controller
                  control={control}
                  name="contrasena"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <Campo
                      etiqueta="Contraseña"
                      soloPlaceholder
                      style={s.campoClave}
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      secureTextEntry={!mostrarContrasena}
                      autoComplete="current-password"
                      placeholder="Contraseña"
                      returnKeyType="go"
                      onSubmitEditing={enviarUnaVez}
                      error={errors.contrasena !== undefined ? "Escribe tu contraseña" : undefined}
                    />
                  )}
                />
                <Simbolo tipo="clave" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    mostrarContrasena ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  accessibilityState={{ checked: mostrarContrasena }}
                  onPress={() => fijarMostrarContrasena((valor) => !valor)}
                  style={s.ojo}
                >
                  <View aria-hidden>
                    <Svg
                      width={22}
                      height={22}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={tema.textoTenue}
                      strokeWidth={1.6}
                    >
                      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                      <Circle cx={12} cy={12} r={3} />
                      {mostrarContrasena && <Path d="M4 3l16 18" />}
                    </Svg>
                  </View>
                </Pressable>
              </Cascada>

              <Cascada orden={4}>
                <BotonPrincipal
                  acabado="metal"
                  flecha
                  texto="Entrar"
                  onPress={enviarUnaVez}
                  ocupado={isSubmitting}
                />
              </Cascada>
              {tarda && (
                <Text accessibilityLiveRegion="polite" style={s.ayuda}>
                  El servidor está arrancando. La primera vez puede tardar hasta un minuto.
                </Text>
              )}

              <BotonEnlace
                texto="He olvidado mi contraseña"
                onPress={() => router.push("/recuperar")}
              />

              <Text style={s.ayuda}>
                Tu entrenador crea tu cuenta y te envía el enlace de activación por correo.
              </Text>
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

function Simbolo({ tipo }: { tipo: "correo" | "clave" }) {
  const s = useEstilos()
  const { tema } = useTema()
  return (
    <View style={s.simbolo} pointerEvents="none" aria-hidden>
      <Svg
        width={21}
        height={21}
        viewBox="0 0 24 24"
        fill="none"
        stroke={tema.textoSecundario}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.6}
      >
        {tipo === "correo" ? (
          <>
            <Rect x={2} y={5} width={20} height={14} rx={4} />
            <Path d="m3 7 7 5a3 3 0 0 0 4 0l7-5" />
          </>
        ) : (
          <>
            <Rect x={4} y={10} width={16} height={11} rx={3} />
            <Path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2" />
          </>
        )}
      </Svg>
    </View>
  )
}
const useEstilos = crearEstilos(({ fondoDeAcceso, tema }) =>
  StyleSheet.create({
    pantalla: { flex: 1, ...fondoDeAcceso },
    flexible: { flex: 1 },
    contenido: { flexGrow: 1, backgroundColor: oscuro.tema.fondo },
    escritorio: { flexDirection: "row" },
    superior: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingTop: 18,
    },
    identidad: {
      paddingHorizontal: 24,
      justifyContent: "space-between",
      minHeight: 324,
      flexGrow: 1,
    },
    lateral: { flexBasis: "52%", flexGrow: 0, paddingHorizontal: 28 },
    recorteFoto: { ...StyleSheet.absoluteFill, overflow: "hidden" },
    imagen: { position: "absolute", right: 0, top: 0, width: "100%", height: "100%" },
    emblema: { width: 144, height: 52 },
    panel: {
      backgroundColor: tema.fondo,
      paddingHorizontal: 24,
      paddingTop: 6,
      paddingBottom: 24,
      justifyContent: "center",
    },
    panelAncho: { flex: 1, paddingHorizontal: 24 },
    solapa: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12 },
    formulario: { width: "100%", maxWidth: 420, alignSelf: "center" },
    titular: { paddingVertical: 16 },
    marca: {
      fontFamily: tema.fuentePortada,
      fontSize: 62,
      lineHeight: 68,
      letterSpacing: -1.6,
      color: oscuro.tema.texto,
    },
    grande: { fontSize: 88, lineHeight: 96, marginBottom: 28 },
    oro: { color: oscuro.tema.acento },
    ayuda: {
      color: tema.tenueSobreOscuro,
      fontFamily: tema.fuenteTexto,
      fontSize: 13,
      lineHeight: 19,
      textAlign: "center",
      maxWidth: 300,
      alignSelf: "center",
      marginTop: espacio[12],
    },
    clave: { position: "relative" },
    simbolo: { position: "absolute", left: 16, top: 32 },
    campoConIcono: { paddingLeft: 50, borderRadius: 12, borderColor: tema.borde, minHeight: 56 },
    campoClave: {
      paddingLeft: 50,
      paddingRight: 56,
      borderRadius: 12,
      borderColor: tema.borde,
      minHeight: 56,
    },
    ojo: {
      position: "absolute",
      top: 22,
      right: espacio[4],
      width: alto.tactil,
      height: alto.tactil,
      alignItems: "center",
      justifyContent: "center",
    },
  }),
)
