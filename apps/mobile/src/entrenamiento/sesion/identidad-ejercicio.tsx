import { memo, useId, useState, type ReactNode } from "react"
import {
  Platform,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native"
import Animated, { useAnimatedStyle } from "react-native-reanimated"
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg"
import type { EjercicioPrescrito, GrupoMuscular } from "@alpha-omega/shared"
import { ETIQUETA_DE_GRUPO } from "../../catalogo-ejercicios/grupos"
import { IconoMaterial } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { fotoDeMaterial } from "../../catalogo-ejercicios/fotos-material"
import { materialDelEjercicio } from "../../catalogo-ejercicios/material-ejercicio"
import { ZonaDestacada } from "../../catalogo-ejercicios/zona-destacada"
import { useEntrada } from "../../componentes/transiciones"
import { Pulsable } from "../../componentes/pulsable"
import { EjerciciosDeSesion, MIN_PARA_BUSCAR, type DatosDeEjercicios } from "./ejercicios-de-sesion"
import { alturaRegistro } from "./altura-registro"
import { registroEnDosColumnas } from "./guia-series"
import { Hoja } from "../../componentes/hoja"
import { Icono } from "../../componentes/iconos"
import { crearEstilos, marca } from "../../tema"
import { imagenDeEjercicio } from "./imagenes-ejercicio"
import { tituloDeSeccion } from "./modelo"

function Numero({ numero }: { numero: number }): React.JSX.Element {
  return (
    <Text style={useEstilos().numero} aria-hidden>
      {String(numero).padStart(2, "0")}
    </Text>
  )
}

const Foto = memo(function Foto({
  ejercicio,
  numero,
  grupo,
  apaisada = false,
}: {
  ejercicio: EjercicioPrescrito
  numero: number
  grupo?: GrupoMuscular
  apaisada?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const fondo = useId()
  const ejercicioReal = imagenDeEjercicio(ejercicio.nombre)
  const fuente = ejercicioReal ?? fotoDeMaterial(ejercicio.nombre)
  const limitarAncho = !!fuente && apaisada
  return (
    <View style={limitarAncho ? s.apaisada : s.foto} aria-hidden pointerEvents="none">
      {fuente ? (
        <Image
          source={fuente}
          style={s.imagen}
          accessible={false}
          resizeMode="cover"
          fadeDuration={0}
        />
      ) : (
        <View style={s.sinFoto}>
          {grupo ? <ZonaDestacada grupo={grupo} /> : <Numero numero={numero} />}
        </View>
      )}
      {!!fuente && (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
          <Defs>
            {ejercicioReal ? (
              <LinearGradient id={fondo} x1="18%" y1="100%" x2="46%" y2="4%">
                <Stop offset="0%" stopColor="#070809" stopOpacity={0.96} />
                <Stop offset="37%" stopColor="#070809" stopOpacity={0.68} />
                <Stop offset="84%" stopColor="#070809" stopOpacity={0.02} />
              </LinearGradient>
            ) : (
              <LinearGradient id={fondo} x1="0%" y1="60%" x2="100%" y2="38%">
                <Stop offset="0%" stopColor="#070809" stopOpacity={0.96} />
                <Stop offset="52%" stopColor="#070809" stopOpacity={0.79} />
                <Stop offset="86%" stopColor="#070809" stopOpacity={0.08} />
              </LinearGradient>
            )}
            {limitarAncho && (
              <LinearGradient id={fondo + "-lateral"} x1="0%" y1="0%" x2="30%" y2="0%">
                <Stop offset="0%" stopColor="#101113" />
                <Stop offset="100%" stopColor="#101113" stopOpacity={0} />
              </LinearGradient>
            )}
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${fondo})`} />
          {limitarAncho && <Rect width="100%" height="100%" fill={`url(#${fondo}-lateral)`} />}
        </Svg>
      )}
    </View>
  )
})

type PropsExtra = {
  conexion?: ReactNode
  cinta?: ReactNode
  verTecnica: () => void
}

type Props = DatosDeEjercicios & { tabla: () => void }

/** Tocando el nombre se cambia de ejercicio. El botón de reproducción abre la técnica. */
export function PortadaEjercicio(props: Props & PropsExtra): React.JSX.Element {
  const { orden, indice, tabla, elegir, zonas, verTecnica, circuito } = props
  const actual = orden[indice]!
  const entrada = useEntrada(340)
  const revelarFoto = useAnimatedStyle(() => ({
    opacity: 0.58 + 0.42 * entrada.value,
    transform: [{ scale: 1 + 0.045 * (1 - entrada.value) }],
  }))
  const revelarNombre = useAnimatedStyle(() => ({
    opacity: 0.83 + 0.17 * entrada.value,
    transform: [{ translateY: 9 * (1 - entrada.value) }],
  }))
  const [visible, abrir] = useState(false)
  const { width, fontScale, height } = useWindowDimensions()
  const s = useEstilos()
  const bloque =
    actual.seccion && actual.seccion !== "principal"
      ? tituloDeSeccion(actual.seccion, circuito)
      : null
  const rotulo = (bloque ? bloque + " · " : "") + `Ejercicio ${indice + 1} / ${orden.length}`
  const doble = registroEnDosColumnas({ width, height, fontScale })
  const espacio = alturaRegistro({ width, height, fontScale })
  const minima = espacio === "minima"
  const alto = doble
    ? 146
    : minima
      ? Math.max(134, height - 504)
      : espacio === "baja"
        ? Math.min(196, Math.max(178, height - 497))
        : Math.min(
            290,
            Math.max(145, Math.min(Math.round(width * 0.58), Math.round(height * 0.275))),
          )
  const grupo = zonas.get(actual.ejercicioId)
  const ilustrada = !imagenDeEjercicio(actual.nombre)
  const material = ilustrada ? materialDelEjercicio(actual.nombre) : null
  const etiqueta = [grupo && ETIQUETA_DE_GRUPO[grupo], material].filter(Boolean).join(" · ")
  const extenso = actual.nombre.length > 24 || fontScale > 1.3
  return (
    <View style={[s.portada, doble && s.portadaLateral, { minHeight: alto }]}>
      <Animated.View pointerEvents="none" style={[s.foto, revelarFoto]} aria-hidden>
        <Foto
          ejercicio={actual}
          numero={indice + 1}
          grupo={grupo}
          apaisada={!doble && width > alto * (16 / 9)}
        />
      </Animated.View>
      <Animated.View
        style={[
          s.identidad,
          doble && s.identidadLateral,
          ilustrada && s.ilustrada,
          espacio === "baja" && s.baja,
          minima && s.minima,
          !!props.conexion &&
            !minima && {
              paddingTop:
                espacio === "baja"
                  ? Math.max(54, Math.ceil(36 * fontScale + 18))
                  : Math.max(58, Math.ceil(36 * fontScale + 20)),
            },
          revelarNombre,
        ]}
      >
        <Pulsable
          accessibilityRole="button"
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : [rotulo, actual.nombre, ilustrada && etiqueta].filter(Boolean).join(", ")
          }
          accessibilityHint="Elegir otro ejercicio o ver la tabla del bloque"
          accessibilityState={{ expanded: visible }}
          onPress={() => abrir(true)}
          style={[s.abrir, espacio !== "normal" && s.cerca]}
        >
          <View style={s.posicion}>
            <Text style={s.bloque}>{rotulo}</Text>
            <View aria-hidden>
              <Svg width={16} height={16} viewBox="0 0 16 16">
                <Path
                  d="m3 6 5 5 5-5"
                  fill="none"
                  stroke={marca.luz}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
          </View>
          <Text
            style={[
              s.titulo,
              (extenso || width < 350 || doble) && s.tituloLargo,
              ilustrada && extenso && s.variante,
              espacio === "baja" && extenso && s.varianteBaja,
              minima && s.nombreMinimo,
            ]}
          >
            {actual.nombre.toUpperCase()}
          </Text>
          {ilustrada && !!etiqueta && (
            <View style={[s.material, espacio !== "normal" && s.materialCorto]}>
              {material && (
                <View aria-hidden>
                  <IconoMaterial
                    material={material}
                    color={marca.luz}
                    tamano={espacio === "normal" ? 27 : minima ? 20 : 18}
                  />
                </View>
              )}
              <Text style={s.etiqueta}>{etiqueta}</Text>
            </View>
          )}
        </Pulsable>
        <Pulsable
          onPress={verTecnica}
          accessibilityRole="button"
          accessibilityLabel={"Ver técnica — " + actual.nombre}
          style={[s.tecnica,             (ilustrada || minima) && s.tecnicaSobreMapa]}
        >
          <Icono nombre="reproducir" tamano={24} color="#FFFFFF" />
        </Pulsable>
      </Animated.View>
      {props.conexion && (
        <View
          pointerEvents="box-none"
          style={[s.conexion, doble && s.conexionLateral, minima && s.conexionCorta]}
        >
          {props.conexion}
        </View>
      )}
      {!minima && (
        <View
          pointerEvents="none"
          style={[s.cinta, (doble || espacio === "baja") && s.cintaAlta]}
          aria-hidden
        >
          {props.cinta}
        </View>
      )}
      <Hoja
        visible={visible}
        titulo="Ejercicios"
        anchoMaximo={690}
        listaPropia={orden.length >= MIN_PARA_BUSCAR}
        alCerrar={() => abrir(false)}
        accionCabecera={
          <Pulsable
            accessibilityLabel="Ver tabla del bloque"
            onPress={() => {
              abrir(false)
              tabla()
            }}
            style={s.tabla}
          >
            <Text style={s.textoTabla}>{width / fontScale < 355 ? "Tabla" : "Ver tabla"}</Text>
          </Pulsable>
        }
      >
        {visible && (
          <EjerciciosDeSesion
            orden={orden}
            indice={indice}
            zonas={zonas}
            circuito={circuito}
            series={props.series}
            elegir={(e) => {
              abrir(false)
              elegir(e)
            }}
          />
        )}
      </Hoja>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema, tipo }) =>
  StyleSheet.create({
    portada: {
      marginHorizontal: -22,
      overflow: "hidden",
      justifyContent: "flex-end",
      backgroundColor: "#101113",
    },
    conexion: { position: "absolute", top: 6, left: 14, right: 10 },
    conexionLateral: { left: 8, right: 8 },
    // Entre el aviso de conexión y el nombre: no tapa ninguno de los dos.
    cinta: { position: "absolute", top: 40, right: 0, left: 0 },
    cintaAlta: { top: 0 },
    conexionCorta: { left: "auto", right: 8, top: 5, width: 94 },
    baja: { paddingBottom: 7 },
    minima: {
      paddingTop: 9,
      paddingBottom: 9,
      paddingLeft: 16,
      paddingRight: 108,
      justifyContent: "center",
      alignItems: "center",
      flex: 1,
    },
    cerca: { gap: 2 },
    varianteBaja: { fontSize: 22, lineHeight: 26 },
    nombreMinimo: { fontSize: 21, lineHeight: 25 },
    materialCorto: { marginTop: 1 },
    portadaLateral: { marginHorizontal: -8, borderRadius: 12 },
    identidadLateral: { paddingHorizontal: 12, paddingBottom: 10, paddingTop: 16, gap: 7 },
    identidad: {
      flexDirection: "row",
      alignItems: "flex-end",
      paddingHorizontal: 22,
      paddingBottom: 16,
      paddingTop: 24,
      gap: 12,
    },
    abrir: { flex: 1, minHeight: 64, gap: 5, justifyContent: "flex-end" },
    posicion: { flexDirection: "row", gap: 6, alignItems: "center" },
    tabla: {
      minHeight: 44,
      minWidth: 56,
      paddingHorizontal: 10,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: tema.acentoSuave,
      borderRadius: 12,
    },
    textoTabla: { fontFamily: tema.fuenteSemi, fontSize: 15, color: tema.acento },
    foto: { ...StyleSheet.absoluteFill, overflow: "hidden" },
    imagen: { width: "100%", height: "100%" },
    // Una cabecera muy ancha cortaría el rostro al ampliar la foto a todo el ancho.
    // La imagen conserva su alto y el nombre aprovecha la zona libre de la izquierda.
    apaisada: {
      position: "absolute",
      top: 0,
      right: 0,
      height: "100%",
      maxWidth: "100%",
      aspectRatio: 16 / 9,
      overflow: "hidden",
    },
    sinFoto: {
      position: "absolute",
      top: 10,
      bottom: 10,
      width: "27%",
      right: "4%",
      alignItems: "center",
      justifyContent: "center",
    },
    ilustrada: {
      paddingRight: "31%",
      paddingTop: 18,
      justifyContent: "center",
      flex: 1,
      alignItems: "center",
    },
    variante: { fontSize: 24, lineHeight: 30 },
    material: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 4 },
    etiqueta: { fontFamily: tema.fuenteSemi, fontSize: 14, color: marca.luz, flexShrink: 1 },
    tecnicaSobreMapa: {
      position: "absolute",
      right: 10,
      bottom: 9,
      backgroundColor: "rgba(4,4,5,0.82)",
    },
    numero: { fontFamily: tema.fuenteDeporte, color: tema.textoTenue, fontSize: 32 },
    bloque: { ...tipo.micro, color: marca.luz, flexShrink: 1, fontSize: 12, letterSpacing: 1.35 },
    titulo: {
      fontFamily: tema.fuentePortada,
      fontSize: 37,
      lineHeight: 46,
      color: "#FFFFFF",
      letterSpacing: -0.35,
      textShadowColor: "#08090A",
      textShadowRadius: 5,
      textShadowOffset: { width: 0, height: 1 },
    },
    tituloLargo: { fontSize: 27, lineHeight: 35 },
    tecnica: {
      minWidth: 46,
      minHeight: 46,
      borderRadius: 24,
      borderColor: "rgba(255,255,255,0.6)",
      borderWidth: 1,
      backgroundColor: "rgba(0,0,0,0.42)",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 2,
    },
  }),
)
