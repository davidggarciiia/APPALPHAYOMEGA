import { useEffect, useId, useMemo, useRef, useState } from "react"
import { StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent } from "react-native"
import Animated, {
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Line,
  Path,
  Stop,
  Text as TextoSvg,
} from "react-native-svg"

import { crearTrazo } from "./trazado"
import { ZonaGrafica } from "./zona-grafica"
import { CURVA, DURACION, useEstadoMovimiento } from "../componentes/movimiento"
import { fechaCorta } from "../entrenamiento/plan/modelo"
import { crearEstilos, useTema } from "../tema"

export type Punto = { fecha: string; valor: number }

// Solo los rótulos decorativos del eje. El texto y el registro completos
// conservan el tamaño de letra elegido en el dispositivo.
const ESCALA_EJE = 1.3
const ALTO = 140
const MARGEN = 8
/** Hueco a la izquierda para el mínimo y el máximo cuando la gráfica lleva unidad. */
const EJE_VALORES = 54
const Trazo = Animated.createAnimatedComponent(Path)
const PuntoFinal = Animated.createAnimatedComponent(Circle)
const numero = (valor: number): string => Number(valor.toFixed(2)).toString().replace(".", ",")

/** El eje de tiempo no duplica días ni hace que parezcan consecutivas semanas separadas. */
function fechasDelEje(fechas: string[], ancho: number, escala: number, reales: boolean): string[] {
  const inicio = fechas[0]
  const fin = fechas.at(-1)
  if (!inicio || !fin) return []
  if (inicio === fin) return [fechaCorta(inicio)]
  const conAno = inicio.slice(0, 4) !== fin.slice(0, 4)
  const etiqueta = (dia: string) =>
    conAno ? `${fechaCorta(dia)} ${dia.slice(0, 4)}` : fechaCorta(dia)
  const maximo = Math.max(
    2,
    Math.min(5, Math.floor(ancho / (Math.min(escala, ESCALA_EJE) * (conAno ? 79 : 47)))),
  )
  const primero = Date.parse(inicio)
  const dias = (Date.parse(fin) - primero) / 86400000
  const cantidad = Math.min(dias + 1, maximo, reales ? fechas.length : Infinity)
  // En la comparativa semanal solo aparecen fechas con una toma. Si faltan
  // semanas intermedias, no las presentamos como si fuesen equidistantes.
  for (let n = cantidad; n >= 2; n--) {
    const rotulos = Array.from({ length: n }, (_, i) =>
      new Date(primero + Math.round((dias * i) / (n - 1)) * 86400000).toISOString().slice(0, 10),
    )
    if (!reales || rotulos.every((f) => fechas.includes(f))) return rotulos.map(etiqueta)
  }
  return [etiqueta(inicio), etiqueta(fin)]
}

/** Trazo y área comparten un único reloj en el hilo de UI. */
export function Grafica({
  puntos,
  tendencia,
  comparacion,
  descripcion,
  izquierda,
  derecha,
  unidad,
  animar = false,
  seleccion,
}: {
  puntos: Punto[]
  tendencia: Punto[]
  comparacion?: Punto[]
  descripcion: string
  izquierda: string
  derecha: string
  /** Con unidad, el eje enseña el mínimo y el máximo de la serie; sin ella, sin cifras. */
  unidad?: string
  animar?: boolean
  /** El explorador ofrece también dos botones para recorrer la serie sin tocar el trazado. */
  seleccion?: { indice: number; elegir: (indice: number) => void }
}): React.JSX.Element | null {
  const { tema } = useTema()
  const s = useEstilos()
  const { fontScale = 1 } = useWindowDimensions()
  const [ancho, setAncho] = useState(0)
  const { reducido, listo } = useEstadoMovimiento()
  const progreso = useSharedValue(0)
  const opacidadComparacion = useSharedValue(0)
  const ultimaAnimacion = useRef("")
  const alto = comparacion ? 156 : ALTO
  const conEje = unidad !== undefined && !comparacion
  const id = `area-${useId().replace(/[^a-zA-Z0-9]/g, "")}`
  const dibujo = useMemo(() => {
    const otra = comparacion ?? tendencia
    const dias = comparacion ? new Set<string>() : null
    let inicio = "",
      fin = "",
      minimo = Infinity,
      maximo = -Infinity
    for (const serie of otra === puntos ? [puntos] : [puntos, otra]) {
      for (const punto of serie) {
        if (!inicio || punto.fecha < inicio) inicio = punto.fecha
        if (!fin || punto.fecha > fin) fin = punto.fecha
        if (punto.valor < minimo) minimo = punto.valor
        if (punto.valor > maximo) maximo = punto.valor
        dias?.add(punto.fecha)
      }
    }
    const rango = Math.max((maximo - minimo) / 3, 0.1)
    const base = 10 ** Math.floor(Math.log10(rango))
    const paso = ([1, 2, 5, 10].find((n) => n * base >= rango) ?? 10) * base
    const min = comparacion ? Math.floor(minimo / paso) * paso : minimo
    const max = comparacion ? Math.ceil(maximo / paso) * paso : maximo
    const marcas =
      comparacion && Number.isFinite(min)
        ? Array.from({ length: Math.round((max - min) / paso) + 1 }, (_, i) => min + i * paso)
        : []
    const fechas = dias ? [...dias].sort() : inicio ? [inicio, fin] : []
    const primera = Date.parse(inicio)
    const ultima = Date.parse(fin)
    const izquierdo = comparacion ? 30 : conEje ? EJE_VALORES : MARGEN
    const derecho = comparacion ? 12 : MARGEN
    const x = (fecha: string): number =>
      ultima === primera
        ? conEje
          ? (izquierdo + ancho - derecho) / 2
          : ancho / 2
        : izquierdo +
          ((Date.parse(fecha) - primera) / (ultima - primera)) * (ancho - izquierdo - derecho)
    const y = (valor: number): number =>
      max === min ? alto / 2 : MARGEN + (1 - (valor - min) / (max - min)) * (alto - 2 * MARGEN)
    const linea =
      ancho <= 0
        ? []
        : (comparacion ? puntos : tendencia.length > 1 ? tendencia : puntos).map((p) => ({
            x: x(p.fecha),
            y: y(p.valor),
          }))
    const { trazo, longitud } = crearTrazo(linea, ancho)
    const principio = linea[0]
    const final = linea.at(-1)
    return {
      trazo,
      linea,
      trazoComparacion:
        comparacion?.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.fecha)} ${y(p.valor)}`).join(" ") ??
        "",
      area: principio && final ? `${trazo} L${final.x} ${alto} L${principio.x} ${alto} Z` : "",
      longitud,
      final,
      marcas: marcas.map((valor) => ({ valor, y: y(valor) })),
      extremos: (max === min ? [max] : [max, min]).map((valor) => ({ valor, y: y(valor) })),
      fechas: fechasDelEje(fechas, (ancho || 330) - izquierdo - derecho, fontScale, !!comparacion),
    }
  }, [puntos, tendencia, comparacion, alto, ancho, conEje, fontScale])

  // En la vista interactiva se puede cambiar de periodo sin esperar a que termine el dibujo.
  const duracion = seleccion ? DURACION.lento : 900
  useEffect(() => {
    if (!listo || ancho <= 0 || puntos.length < 2) return
    const clave = `${dibujo.trazo}|${dibujo.trazoComparacion}|${reducido}|${animar}`
    if (ultimaAnimacion.current === clave) return
    ultimaAnimacion.current = clave
    cancelAnimation(progreso)
    cancelAnimation(opacidadComparacion)
    progreso.value = reducido || !animar ? 1 : 0
    opacidadComparacion.value = reducido || !animar ? 1 : 0
    if (!reducido && animar) {
      progreso.value = withTiming(1, { duration: duracion, easing: CURVA.entrada })
      if (comparacion)
        opacidadComparacion.value = withTiming(1, { duration: 200, easing: CURVA.entrada })
    }
  }, [
    dibujo.trazo,
    duracion,
    dibujo.trazoComparacion,
    ancho,
    puntos.length,
    listo,
    reducido,
    animar,
    progreso,
    comparacion,
    opacidadComparacion,
  ])

  useEffect(
    () => () => {
      cancelAnimation(progreso)
      cancelAnimation(opacidadComparacion)
    },
    [progreso, opacidadComparacion],
  )

  const seleccionado = seleccion ? dibujo.linea[seleccion.indice] : undefined
  const etiqueta =
    seleccionado && seleccion && puntos[seleccion.indice]
      ? { ...seleccionado, valor: puntos[seleccion.indice]!.valor }
      : undefined
  const longitud = dibujo.longitud
  const trazoAnimado = useAnimatedProps(() => ({
    strokeDashoffset: longitud * (1 - progreso.value),
  }))
  const areaAnimada = useAnimatedProps(() => ({ opacity: progreso.value }))
  const finalAnimado = useAnimatedProps(() => ({ opacity: progreso.value >= 1 ? 1 : 0 }))
  const comparacionAnimada = useAnimatedProps(() => ({ opacity: opacidadComparacion.value }))

  if (puntos.length < 2) return null
  return (
    <View style={s.contenedor}>
      <View>
        <View
          style={{ height: alto }}
          onLayout={(e: LayoutChangeEvent) => setAncho(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="image"
          accessibilityLabel={descripcion}
        >
          {ancho > 0 && dibujo.final && (
            <View aria-hidden>
              <Svg width={ancho} height={alto}>
                <Defs>
                  <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={tema.acento} stopOpacity={0.18} />
                    <Stop offset="1" stopColor={tema.acento} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                {comparacion
                  ? dibujo.marcas.map((marca) => (
                      <G key={marca.valor}>
                        <Line
                          x1={30}
                          x2={ancho}
                          y1={marca.y}
                          y2={marca.y}
                          stroke={tema.borde}
                          strokeWidth={1}
                        />
                        <TextoSvg
                          testID="grafica-eje-kg"
                          x={0}
                          y={marca.y + 4}
                          fontSize={11}
                          fontFamily={tema.fuenteTexto}
                          fill={tema.textoTenue}
                        >
                          {numero(marca.valor)}
                        </TextoSvg>
                      </G>
                    ))
                  : [0.25, 0.5, 0.75].map((fraccion) => (
                      <Line
                        key={fraccion}
                        x1={conEje ? EJE_VALORES - 6 : 0}
                        x2={ancho}
                        y1={alto * fraccion}
                        y2={alto * fraccion}
                        stroke={tema.borde}
                        strokeWidth={1}
                      />
                    ))}
                {conEje &&
                  dibujo.extremos.map((marca) => (
                    <TextoSvg
                      key={marca.valor}
                      testID="grafica-eje-valor"
                      x={0}
                      y={marca.y + 4}
                      fontSize={11}
                      fontFamily={tema.fuenteTexto}
                      fill={tema.textoTenue}
                    >
                      {`${numero(marca.valor)} ${unidad}`}
                    </TextoSvg>
                  ))}
                {!comparacion && (
                  <Trazo d={dibujo.area} fill={`url(#${id})`} animatedProps={areaAnimada} />
                )}
                {comparacion && (
                  <Trazo
                    testID="grafica-comparacion"
                    d={dibujo.trazoComparacion}
                    fill="none"
                    stroke={tema.textoTenue}
                    strokeWidth={2}
                    strokeDasharray={[5, 5]}
                    animatedProps={comparacionAnimada}
                  />
                )}
                <Trazo
                  testID="grafica-linea"
                  d={dibujo.trazo}
                  fill="none"
                  stroke={tema.acento}
                  strokeWidth={3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={dibujo.longitud > 0 ? [dibujo.longitud] : undefined}
                  animatedProps={trazoAnimado}
                />
                {comparacion && (
                  <PuntoFinal
                    cx={seleccionado?.x ?? dibujo.final.x}
                    cy={seleccionado?.y ?? dibujo.final.y}
                    r={11}
                    fill={tema.acento}
                    fillOpacity={0.14}
                    animatedProps={finalAnimado}
                  />
                )}
                {!seleccionado && (
                  <PuntoFinal
                    cx={dibujo.final.x}
                    cy={dibujo.final.y}
                    r={7}
                    fill={tema.superficie}
                    stroke={tema.acento}
                    strokeWidth={2}
                    animatedProps={finalAnimado}
                  />
                )}
                {comparacion && (
                  <TextoSvg
                    testID={etiqueta ? "grafica-valor-seleccionado" : "grafica-valor-final"}
                    x={
                      etiqueta && etiqueta.x < ancho / 2
                        ? etiqueta.x + 10
                        : (etiqueta?.x ?? dibujo.final.x) - 10
                    }
                    y={Math.max(14, (etiqueta?.y ?? dibujo.final.y) - 12)}
                    textAnchor={etiqueta && etiqueta.x < ancho / 2 ? "start" : "end"}
                    fontFamily={tema.fuenteTexto}
                    fontSize={12}
                    fill={tema.acento}
                  >
                    {numero(etiqueta?.valor ?? puntos.at(-1)!.valor)}
                  </TextoSvg>
                )}
                {!seleccionado && (
                  <PuntoFinal
                    cx={dibujo.final.x}
                    cy={dibujo.final.y}
                    r={3}
                    fill={tema.acento}
                    animatedProps={finalAnimado}
                  />
                )}
                {seleccionado && (
                  <G>
                    <Line
                      x1={seleccionado.x}
                      x2={seleccionado.x}
                      y1={MARGEN}
                      y2={alto - MARGEN}
                      stroke={tema.textoTenue}
                      strokeDasharray={[3, 5]}
                      strokeWidth={1}
                    />
                    {dibujo.linea.length < 24 &&
                      dibujo.linea.map(({ x, y }, i) => (
                        <Circle key={i} cx={x} cy={y} r={3.5} fill={tema.acento} />
                      ))}
                    <Circle
                      cx={seleccionado.x}
                      cy={seleccionado.y}
                      r={7}
                      stroke={tema.texto}
                      fill={tema.fondo}
                      strokeWidth={2}
                    />
                    <Circle cx={seleccionado.x} cy={seleccionado.y} r={3.5} fill={tema.acento} />
                  </G>
                )}
              </Svg>
            </View>
          )}
        </View>
        {seleccion && ancho > 0 && dibujo.final && (
          <ZonaGrafica linea={dibujo.linea} seleccion={seleccion} />
        )}
      </View>
      <View
        style={[s.pie, conEje && s.pieConEje, dibujo.fechas.length === 1 && s.centrado]}
        accessible={false}
      >
        {dibujo.fechas.map((fecha, i) => (
          <Text
            key={i}
            testID="grafica-fecha"
            maxFontSizeMultiplier={ESCALA_EJE}
            style={s.etiqueta}
            accessibilityLabel={
              i === 0 ? izquierda : i === dibujo.fechas.length - 1 ? derecha : fecha
            }
          >
            {fecha}
          </Text>
        ))}
      </View>
    </View>
  )
}

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    contenedor: { gap: 8, width: "100%", maxWidth: 330, alignSelf: "center" },
    pie: { flexDirection: "row", justifyContent: "space-between" },
    centrado: { justifyContent: "center" },
    pieConEje: { paddingLeft: EJE_VALORES - MARGEN },
    etiqueta: { color: tema.textoTenue, fontFamily: tema.fuenteTexto, fontSize: 12 },
  }),
)
