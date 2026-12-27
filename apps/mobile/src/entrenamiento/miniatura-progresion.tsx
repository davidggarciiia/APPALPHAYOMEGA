import { memo } from "react"
import { Image, type ImageSourcePropType, StyleSheet, Text, View } from "react-native"
import { fotoDeMaterial } from "../catalogo-ejercicios/fotos-material"
import { imagenDeEjercicio } from "./sesion/imagenes-ejercicio"
import { crearEstilos, useTema } from "../tema"
import Svg, { Polyline, Circle } from "react-native-svg"
import { Icono } from "../componentes/iconos"

export function fotoDeProgresion(nombre: string): ImageSourcePropType | undefined {
  return imagenDeEjercicio(nombre, true) ?? fotoDeMaterial(nombre, true)
}

/** Sparkline de las semanas registradas. El último punto siempre queda a la derecha. */
export function trazoSemanal(
  valores: readonly number[],
): { puntos: string; ultimo: number } | null {
  const tramo = valores.slice(-6)
  if (tramo.length < 2 || !tramo.every(Number.isFinite)) return null
  const minimo = Math.min(...tramo)
  const rango = Math.max(...tramo) - minimo
  const y = tramo.map((v) => (rango ? Math.round(26 - (20 * (v - minimo)) / rango) : 16))
  return {
    puntos: y.map((valor, i) => Math.round(3 + (38 * i) / (y.length - 1)) + "," + valor).join(" "),
    ultimo: y[y.length - 1]!,
  }
}

function Tendencia({ datos }: { datos: readonly number[] }): React.JSX.Element {
  const { tema } = useTema()
  const trazo = trazoSemanal(datos)
  if (!trazo) return <Icono nombre="ejercicios" color={tema.textoTenue} tamano={23} />
  return (
    <Svg width={42} height={32} viewBox="0 0 45 32" testID="tendencia-semanal">
      <Polyline
        points={trazo.puntos}
        fill="none"
        stroke={tema.acento}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={41} cy={trazo.ultimo} r={3} fill={tema.acento} />
    </Svg>
  )
}

export const MiniaturaProgresion = memo(function MiniaturaProgresion({
  nombre,
  foto,
  tendencia,
}: {
  nombre: string
  foto?: ImageSourcePropType
  tendencia?: readonly number[]
}) {
  const s = useEstilos()
  return (
    <View style={s.miniatura} aria-hidden>
      {foto ? (
        <Image
          source={foto}
          style={s.imagen}
          accessible={false}
          resizeMode="cover"
          fadeDuration={0}
        />
      ) : tendencia ? (
        <Tendencia datos={tendencia} />
      ) : (
        <Text style={s.inicial}>{nombre.trim().slice(0, 1).toLocaleUpperCase("es")}</Text>
      )}
    </View>
  )
})

const useEstilos = crearEstilos(({ tema }) =>
  StyleSheet.create({
    miniatura: {
      width: 48,
      height: 50,
      backgroundColor: tema.superficieAlta,
      borderRadius: 9,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 3,
    },
    imagen: { width: "100%", height: "100%" },
    inicial: { color: tema.textoTenue, fontFamily: tema.fuenteBoton, fontSize: 18 },
  }),
)
