import { memo, useId, useMemo, useState, type ReactNode } from "react"
import {
  Platform,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native"
import Animated, { useAnimatedStyle } from "react-native-reanimated"
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg"
import type { EjercicioPrescrito, GrupoMuscular, Prescripcion } from "@alpha-omega/shared"
import { ETIQUETA_DE_GRUPO } from "../../catalogo-ejercicios/grupos"
import { MiniaturaEjercicio, IconoMaterial } from "../../catalogo-ejercicios/miniatura-ejercicio"
import { fotoDeMaterial } from "../../catalogo-ejercicios/fotos-material"
import { materialDelEjercicio } from "../../catalogo-ejercicios/material-ejercicio"
import { ZonaDestacada } from "../../catalogo-ejercicios/zona-destacada"
import { normalizar } from "../../lib/busqueda"
import { useEntrada } from "../../componentes/transiciones"
import { Pulsable } from "../../componentes/pulsable"
import { indiceDeSesion } from "./selector-sesion"
import { registroEnDosColumnas } from "./guia-series"
import { Hoja } from "../../componentes/hoja"
import { Icono } from "../../componentes/iconos"
import { crearEstilos, marca, radio, useTema } from "../../tema"
import { imagenDeEjercicio } from "./imagenes-ejercicio"
import type { SerieReal } from "./campos-serie"
import { tituloDeSeccion, type Seccion } from "./modelo"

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
  mini = false,
  apaisada = false,
}: {
  ejercicio: EjercicioPrescrito
  numero: number
  grupo?: GrupoMuscular
  mini?: boolean
  apaisada?: boolean
}): React.JSX.Element {
  const s = useEstilos()
  const fondo = useId()
  const ejercicioReal = imagenDeEjercicio(ejercicio.nombre, mini)
  const fuente = ejercicioReal ?? fotoDeMaterial(ejercicio.nombre, mini)
  const limitarAncho = !!fuente && apaisada && !mini
  if (mini && !fuente && grupo)
    return <MiniaturaEjercicio nombre={ejercicio.nombre} grupo={grupo} />
  return (
    <View
      style={mini ? s.mini : limitarAncho ? s.apaisada : s.foto}
      aria-hidden
      pointerEvents="none"
    >
      {fuente ? (
        <Image
          source={fuente}
          style={s.imagen}
          accessible={false}
          resizeMode="cover"
          fadeDuration={0}
        />
      ) : (
        <View style={mini ? s.miniSinFoto : s.sinFoto}>
          {grupo ? <ZonaDestacada grupo={grupo} /> : <Numero numero={numero} />}
        </View>
      )}
      {!mini && !!fuente && (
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
  verTecnica: () => void
}

type Props = {
  grupos: Seccion[]
  circuito: Prescripcion["circuito"]
  orden: EjercicioPrescrito[]
  indice: number
  zonas: ReadonlyMap<string, GrupoMuscular>
  series: readonly SerieReal[]
  elegir: (ejercicio: EjercicioPrescrito) => void
  tabla: () => void
}

function Tira({
  grupos,
  circuito,
  orden,
  indice,
  zonas,
  series,
  elegir,
}: Omit<Props, "tabla">): React.JSX.Element {
  const s = useEstilos()
  const { tema } = useTema()
  const [buscar, setBuscar] = useState("")
  const [soloPendientes, pendientes] = useState(false)
  const datos = useMemo(() => indiceDeSesion(orden, zonas, series), [orden, zonas, series])
  const terminos = normalizar(buscar).split(/\s+/).filter(Boolean)
  const visibles = grupos
    .map((g) => ({
      ...g,
      ejercicios: g.ejercicios.filter((e) => {
        const dato = datos.get(e.id)
        return (
          dato &&
          (!soloPendientes || dato.pendiente) &&
          terminos.every((palabra) => dato.clave.includes(palabra))
        )
      }),
    }))
    .filter((g) => g.ejercicios.length)
  const nPendientes = Array.from(datos.values()).filter((e) => e.pendiente).length
  return (
    <View style={s.lista}>
      {orden.length >= 7 && (
        <View style={s.buscador}>
          <View style={s.busqueda}>
            <TextInput
              style={s.campo}
              placeholder="Buscar por nombre o músculo"
              placeholderTextColor={tema.textoTenue}
              accessibilityLabel="Buscar en esta sesión"
              value={buscar}
              onChangeText={setBuscar}
              maxLength={120}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {buscar.length > 0 && (
              <Pulsable onPress={() => setBuscar("")} style={s.accion}>
                <Text style={s.textoTabla}>Limpiar</Text>
              </Pulsable>
            )}
          </View>
          {nPendientes > 0 && nPendientes < orden.length && (
            <Pulsable
              style={s.accion}
              accessibilityState={{ selected: soloPendientes }}
              onPress={() => pendientes(!soloPendientes)}
            >
              <Text style={s.textoTabla}>
                {soloPendientes ? "Ver todos" : "Solo pendientes (" + nPendientes + ")"}
              </Text>
            </Pulsable>
          )}
        </View>
      )}
      {!visibles.length && (
        <Text style={s.resumen} accessibilityLiveRegion="polite">
          Ningún ejercicio coincide con tu búsqueda.
        </Text>
      )}
      {visibles.map((g) => (
        <View key={g.seccion} style={s.seccion}>
          <Text style={s.subtitulo}>{tituloDeSeccion(g.seccion, circuito)}</Text>
          {g.ejercicios.map((e) => {
            const { posicion: i, completa, resumen, pauta, grupo } = datos.get(e.id)!
            const actual = i === indice
            return (
              <Pressable
                key={e.id}
                accessibilityRole="button"
                accessibilityState={{ selected: actual }}
                {...(Platform.OS === "web" && { "aria-pressed": actual })}
                accessibilityLabel={
                  Platform.OS === "web"
                    ? undefined
                    : `${i + 1}. ${e.nombre}, ${pauta ? "primera serie " + pauta + ", " : ""}${resumen}${actual ? ", en pantalla" : ""}`
                }
                onPress={() => elegir(e)}
                style={({ pressed }) => [s.item, actual && s.elegido, pressed && s.pulsado]}
              >
                <Foto ejercicio={e} grupo={grupo} numero={i + 1} mini />
                <View style={s.info}>
                  <Text style={s.nombre}>
                    {i + 1}. {e.nombre}
                  </Text>
                  {pauta && <Text style={s.pauta}>1.ª serie · {pauta}</Text>}
                  <Text style={[s.resumen, completa && s.completa]}>{resumen}</Text>
                </View>
                <Icono
                  nombre={completa ? "hecho" : "adelante"}
                  color={completa ? tema.exito : actual ? tema.acento : tema.textoTenue}
                  tamano={19}
                />
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

/** La foto es también la entrada al selector. El indicador va unido al nombre. */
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
  const alto = doble
    ? 146
    : Math.min(290, Math.max(145, Math.min(Math.round(width * 0.58), Math.round(height * 0.275))))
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
          !!props.conexion && { paddingTop: Math.max(58, Math.ceil(36 * fontScale + 20)) },
          revelarNombre,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            Platform.OS === "web"
              ? undefined
              : [rotulo, actual.nombre, ilustrada && etiqueta].filter(Boolean).join(", ")
          }
          accessibilityHint="Elegir otro ejercicio o ver la tabla del bloque"
          accessibilityState={{ expanded: visible }}
          onPress={() => abrir(true)}
          style={({ pressed }) => [s.abrir, pressed && s.pulsado]}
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
            ]}
          >
            {actual.nombre.toUpperCase()}
          </Text>
          {ilustrada && !!etiqueta && (
            <View style={s.material}>
              {material && (
                <View aria-hidden>
                  <IconoMaterial material={material} color={marca.luz} tamano={27} />
                </View>
              )}
              <Text style={s.etiqueta}>{etiqueta}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          onPress={verTecnica}
          accessibilityRole="button"
          accessibilityLabel={"Ver técnica — " + actual.nombre}
          style={({ pressed }) => [
            s.tecnica,
            ilustrada && s.tecnicaSobreMapa,
            pressed && s.pulsado,
          ]}
        >
          <Icono nombre="reproducir" tamano={24} color="#FFFFFF" />
        </Pressable>
      </Animated.View>
      {props.conexion && (
        <View pointerEvents="box-none" style={[s.conexion, doble && s.conexionLateral]}>
          {props.conexion}
        </View>
      )}
      <Hoja visible={visible} titulo="Ejercicios" alCerrar={() => abrir(false)}>
        {visible && (
          <View style={s.hoja}>
            <Tira
              {...props}
              elegir={(e) => {
                abrir(false)
                elegir(e)
              }}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                abrir(false)
                tabla()
              }}
              style={({ pressed }) => [s.tabla, pressed && s.pulsado]}
            >
              <Text style={s.textoTabla}>Ver tabla del bloque</Text>
            </Pressable>
          </View>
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
    pulsado: { opacity: 0.72 },
    hoja: { gap: 8, maxWidth: 650, width: "100%", alignSelf: "center" },
    tabla: { minHeight: 48, alignItems: "center", justifyContent: "center" },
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
    mini: {
      width: 78,
      height: 60,
      borderRadius: 10,
      overflow: "hidden",
      backgroundColor: tema.superficieAlta,
    },
    miniSinFoto: { flex: 1, alignItems: "center", justifyContent: "center" },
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
    buscador: { gap: 4 },
    busqueda: { flexDirection: "row", alignItems: "center", gap: 10 },
    campo: {
      flex: 1,
      minWidth: 0,
      minHeight: 46,
      paddingVertical: 9,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: tema.borde,
      backgroundColor: tema.fondo,
      color: tema.texto,
      fontSize: 15,
    },
    accion: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
    pauta: { fontSize: 13, fontFamily: tema.fuenteSemi, color: tema.acento },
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
    lista: { gap: 18, maxWidth: 650, width: "100%", alignSelf: "center", paddingBottom: 12 },
    seccion: { gap: 8 },
    subtitulo: { ...tipo.micro, color: tema.textoTenue, marginTop: 8, marginBottom: 2 },
    item: {
      flexDirection: "row",
      gap: 11,
      alignItems: "center",
      padding: 8,
      borderRadius: radio.tarjetaInterna,
      borderColor: tema.borde,
      borderWidth: 1,
    },
    elegido: { backgroundColor: tema.acentoSuave, borderColor: tema.acento },
    info: { flex: 1, gap: 3 },
    nombre: { fontFamily: tema.fuenteBoton, color: tema.texto, fontSize: 15 },
    resumen: { fontFamily: tema.fuenteTexto, color: tema.textoSecundario, fontSize: 13 },
    completa: { color: tema.exito },
  }),
)
